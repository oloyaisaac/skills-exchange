package com.example.data.remote

import android.content.Context
import android.net.Uri
import android.util.Log
import com.example.BuildConfig
import com.example.data.db.DisputeEntity
import com.example.data.db.GuarantorEntity
import com.example.data.db.JobPostEntity
import com.example.data.db.ServiceProviderEntity
import com.example.data.db.SosIncidentEntity
import com.example.data.db.UserProfileEntity
import com.example.util.GuarantorValidators
import com.example.util.CrashSafeReporting
import com.example.util.CrashReporting
import com.example.util.Breadcrumb
import com.example.util.JobStatusVocabulary
import com.example.util.Money
import com.example.util.DisputeMoney
import com.example.util.ResolvedOpportunityLink
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseNetworkException
// C2-1: FirebaseTooManyRequestsException lives in firebase-common's `com.google.firebase` package
// (verified in firebase-common-22.1.0.aar), not in `com.google.firebase.auth`.
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import java.util.UUID

/** R09-P2-02: shown when a consent receipt could not be written — never a success claim. */
private const val CONSENT_FAILURE =
    "We could not record your agreement, so nothing was saved. Check your connection and try again."

/** R09: shown when a withdrawal could not be recorded — nothing changed, and it says so. */
private const val WITHDRAWAL_FAILURE =
    "We could not record the withdrawal. Nothing changed; please try again."

/** REM-098: shown when an optional-purpose decision could not be recorded — nothing changed. */
private const val OPTIONAL_WITHDRAWAL_FAILURE =
    "We could not record your marketing choice. Nothing changed; please try again."

/** R13-P2-03: bound on the live chat tail. Documented in docs/ops/RELIABILITY_AND_PERFORMANCE.md. */
private const val CHAT_STREAM_LIMIT = 200L

/**
 * GAP-007 AC4: how many reports the history screen reads.
 *
 * A person's own reports are few -- `MAX_OPEN_REPORTS_PER_SUBJECT` caps a subject at 5 open ones, so
 * 100 is far past anything a genuine history reaches. The bound exists so the listener cannot grow
 * without limit, not because the list is expected to be long.
 */
private const val REPORT_HISTORY_LIMIT = 100L

/**
 * REM-027: what the server said about a cancellation.
 *
 * `refundOwedUgx` is deliberately nullable and distinct from `ok`: a cancellation can succeed while
 * owing nothing (an unfunded job), and the screen must not render "0 UGX refunded" as if a refund had
 * been attempted. `message` is the server's sentence -- the client does not compose one, because the
 * client cannot know whether an operator still has to release the money.
 */
data class CancellationOutcome(
    val ok: Boolean,
    val refundOwedUgx: Long?,
    val message: String
)

/** Server-owned availability state needed to restore a worker's finite pause after app restart. */
data class WorkerAvailabilitySnapshot(
    val exists: Boolean,
    val isAvailable: Boolean,
    val unavailableUntil: Long?,
    val serverNow: Long
)

/** The server-selected end instant and clock reading for a temporary availability pause. */
data class TemporaryAvailabilityPause(
    val unavailableUntil: Long,
    val serverNow: Long
)

data class DisputeAppealSnapshot(
    val status: String,
    val eligible: Boolean,
    val eligibilityReason: String?,
    val deadlineAtMillis: Long?,
    val appealStatus: String,
    /** Server-stored idempotency key, exposed only by the party-scoped status callable. */
    val requestId: String?,
    val submittedByMe: Boolean,
    val grounds: String?,
    val submittedAtMillis: Long?,
    val outcome: String?,
    val decidedAtMillis: Long?
)

data class DisputePageCursor(val disputeId: String)

data class PartyDisputeRecord(
    val dispute: DisputeEntity,
    val appeal: DisputeAppealSnapshot,
    val reference: String?
)

data class PartyDisputePage(
    val records: List<PartyDisputeRecord>,
    val hasMore: Boolean,
    val nextCursor: DisputePageCursor?,
    val skippedMalformed: Int
)

data class PaymentReceiptCursor(val historyAtMillis: Long, val receiptId: String)

data class PaymentReceipt(
    val receiptId: String,
    val receiptType: String,
    val payerUid: String,
    val jobId: String,
    val collectionTransactionId: String,
    val amountUgx: Long,
    val providerAmountUgx: Long?,
    val platformFeeUgx: Long?,
    val currency: String,
    val status: String,
    val reference: String,
    val provider: String,
    val method: String,
    val historyAtMillis: Long,
    val pricingStatus: String?,
    val escrowStatus: String?,
    val refundId: String?,
    val workerUid: String?
)

data class PaymentReceiptPage(
    val receipts: List<PaymentReceipt>,
    val hasMore: Boolean,
    val nextCursor: PaymentReceiptCursor?
)

private fun safeEpochMillis(value: Any?): Long? {
    val raw = (value as? Number)?.toDouble() ?: return null
    if (!raw.isFinite() || raw < 0.0 || raw > 9_007_199_254_740_991.0 || raw % 1.0 != 0.0) return null
    return raw.toLong()
}

private fun safeReceiptAmount(value: Any?): Long? = safeEpochMillis(value)?.takeIf { it > 0L }

private fun safeReceiptMoney(value: Any?): Long? {
    val raw = (value as? Number)?.toDouble() ?: return null
    if (!raw.isFinite() || raw < 0.0 || raw > 9_007_199_254_740_991.0 || raw % 1.0 != 0.0) return null
    return raw.toLong()
}

private val DISPUTE_APPEAL_REQUEST_ID_PATTERN = Regex("^[A-Za-z0-9_-]{8,128}$")

internal fun parseDisputeAppealSnapshot(value: Any?): DisputeAppealSnapshot? {
    val row = value as? Map<*, *> ?: return null
    val status = row["status"] as? String ?: return null
    val eligible = row["eligible"] as? Boolean ?: return null
    val appealStatus = row["appealStatus"] as? String ?: return null
    return DisputeAppealSnapshot(
        status = status,
        eligible = eligible,
        eligibilityReason = row["eligibilityReason"] as? String,
        deadlineAtMillis = safeEpochMillis(row["deadlineAtMillis"]),
        appealStatus = appealStatus,
        requestId = (row["requestId"] as? String)?.takeIf(DISPUTE_APPEAL_REQUEST_ID_PATTERN::matches),
        submittedByMe = row["submittedByMe"] as? Boolean ?: false,
        grounds = row["grounds"] as? String,
        submittedAtMillis = safeEpochMillis(row["submittedAtMillis"]),
        outcome = row["outcome"] as? String,
        decidedAtMillis = safeEpochMillis(row["decidedAtMillis"])
    )
}

private fun safeDisputeIdentifier(value: Any?): String? = (value as? String)?.takeIf { id ->
    id.isNotBlank() && id.length <= 1_500 && id == id.trim() && id != "." && id != ".." &&
        id.none { it == '/' || it.code < 32 || it.code == 127 }
}

internal fun parsePartyDisputeRecord(value: Any?): PartyDisputeRecord? {
    val row = value as? Map<*, *> ?: return null
    val disputeId = safeDisputeIdentifier(row["disputeId"]) ?: return null
    val jobId = safeDisputeIdentifier(row["jobId"]) ?: return null
    val reportedBy = safeDisputeIdentifier(row["reportedBy"]) ?: return null
    val reportedUserId = safeDisputeIdentifier(row["reportedUserId"]) ?: return null
    val reason = (row["disputeReason"] as? String)?.takeIf { it.isNotBlank() && it.length <= 120 } ?: return null
    val status = (row["status"] as? String)?.takeIf { it.isNotBlank() && it.length <= 80 } ?: return null
    val description = row["description"] as? String ?: return null
    if (reportedBy == reportedUserId || description.length > 4_000) return null
    val appeal = parseDisputeAppealSnapshot(row) ?: return null
    val resolutionType = (row["resolutionType"] as? String)?.takeIf { it.length <= 80 }.orEmpty()
    val resolutionAmountMinor = when (val raw = row["resolutionAmount"]) {
        null -> if (resolutionType.isBlank()) 0L else null
        is Number -> DisputeMoney.fromUgx(raw.toDouble())
        else -> null
    }
    val evidenceUrls = (row["evidenceUrls"] as? List<*>)
        .orEmpty()
        .mapNotNull { it as? String }
        .filter { it.isNotBlank() && it.length <= 2_000 }
        .take(20)
    val createdAt = safeEpochMillis(row["createdAtMillis"]) ?: 0L
    val updatedAt = safeEpochMillis(row["updatedAtMillis"]) ?: createdAt
    val resolvedAt = safeEpochMillis(row["resolvedAtMillis"]) ?: 0L
    val dispute = DisputeEntity(
        id = disputeId,
        jobId = jobId,
        reportedBy = reportedBy,
        reportedUserId = reportedUserId,
        disputeReason = reason,
        description = description,
        evidenceUrlsCsv = evidenceUrls.joinToString(","),
        status = status,
        adminNotes = "",
        resolutionType = resolutionType,
        resolutionAmountMinor = resolutionAmountMinor,
        createdAt = createdAt,
        updatedAt = updatedAt,
        resolvedAt = resolvedAt,
        resolvedBy = ""
    )
    // A reference is optional metadata, not a fallback identifier. Ignore malformed server values.
    val reference = DisputeFilingReceipt.validReference(row["reference"])
    return PartyDisputeRecord(dispute, appeal, reference)
}

internal fun parsePaymentReceipt(value: Any?): PaymentReceipt? {
    val row = value as? Map<*, *> ?: return null
    val receiptId = row["receiptId"] as? String ?: return null
    val receiptType = row["receiptType"] as? String ?: return null
    val payerUid = row["payerUid"] as? String ?: return null
    val jobId = row["jobId"] as? String ?: return null
    val collectionTransactionId = row["collectionTransactionId"] as? String ?: return null
    val amountUgx = safeReceiptAmount(row["amountUgx"]) ?: return null
    val providerAmountUgx = when (val raw = row["providerAmountUgx"]) {
        null -> null // Older server receipts did not expose a separate provider-amount field.
        else -> safeReceiptMoney(raw)?.takeIf { it > 0L } ?: return null
    }
    val pricingStatus = row["pricingStatus"] as? String
    val platformFeeUgx = if (pricingStatus == "VERIFIED") {
        val raw = if (row.containsKey("platformFeeUgx")) row["platformFeeUgx"]
        else (row["pricingSnapshot"] as? Map<*, *>)?.get("platformFeeUgx")
        if (raw == null) null else safeReceiptMoney(raw) ?: return null
    } else {
        // An unverified or absent pricing status never turns a stored number into a fee claim.
        null
    }
    val currency = row["currency"] as? String ?: return null
    val status = row["status"] as? String ?: return null
    val reference = row["reference"] as? String ?: return null
    val provider = row["provider"] as? String ?: return null
    val method = row["method"] as? String ?: return null
    val parties = row["parties"] as? Map<*, *> ?: return null
    val partyPayerUid = parties["payerUid"] as? String ?: return null
    val workerUid = when (val raw = parties["workerUid"]) {
        null -> null
        is String -> raw.takeIf { it.isNotBlank() } ?: return null
        else -> return null
    }
    val historyAtMillis = safeReceiptAmount(row["historyAtMillis"]) ?: return null
    if (receiptId.isBlank() || payerUid.isBlank() || partyPayerUid != payerUid || jobId.isBlank() ||
        collectionTransactionId.isBlank() || reference.isBlank() || provider.isBlank() || method.isBlank() ||
        currency != "UGX" || receiptType !in setOf("COLLECTION", "REFUND")) return null
    return PaymentReceipt(
        receiptId = receiptId,
        receiptType = receiptType,
        payerUid = payerUid,
        jobId = jobId,
        collectionTransactionId = collectionTransactionId,
        amountUgx = amountUgx,
        providerAmountUgx = providerAmountUgx,
        platformFeeUgx = platformFeeUgx,
        currency = currency,
        status = status,
        reference = reference,
        provider = provider,
        method = method,
        historyAtMillis = historyAtMillis,
        pricingStatus = pricingStatus,
        escrowStatus = row["escrowStatus"] as? String,
        refundId = row["refundId"] as? String,
        workerUid = workerUid
    )
}

/** Result of one compare-and-set status write; only retryable failures consume the outbox budget. */
sealed class JobStatusWriteResult {
    object Applied : JobStatusWriteResult()
    object AlreadyApplied : JobStatusWriteResult()
    object Conflict : JobStatusWriteResult()
    object Unauthorized : JobStatusWriteResult()
    object RetryableFailure : JobStatusWriteResult()
}

/**
 * MATCH-011: the attempt document as the opportunity screen needs it.
 *
 * Read-only and deliberately narrow: the deadline and this worker's own response. The candidate list
 * is not read -- who else was contacted is not information a worker needs, and returning it would
 * mean the rules granting the whole document.
 */
/**
 * MATCH-010: the job fields that decide what the customer is shown, and nothing else.
 *
 * Deliberately not the whole job document: the fewer fields the matching screen reads, the fewer can
 * be stale, and every field here is one the backend writes.
 */
data class JobMatchingSnapshot(
    val jobId: String,
    val status: String?,
    val assignedProviderUid: String?,
    val assignedProviderName: String?,
    val dispatchEnabled: Boolean,
    val dispatchOutcome: String?
)

data class DispatchAttemptView(
    val jobId: String,
    val attemptNumber: Int,
    val deadlineMs: Long?,
    val myResponse: String?
)

/**
 * MATCH-011: what the server said about a decline.
 *
 * The screen needs three facts it must not guess: did it record, was it a repeat, and is the group
 * now closed. `remainingCandidates` is the server's own count -- a client that subtracted locally
 * would show a number that disagrees with the next dispatch decision.
 */
data class DeclineOutcome(
    val declined: Boolean,
    val alreadyDeclined: Boolean,
    val closesAttempt: Boolean,
    val remainingCandidates: List<String>
)

class FirebaseService(private val context: Context? = null) {

    companion object {
        /**
         * Dispatch rounds scanned when resolving a deep link. Three is the platform's own ceiling — the
         * dispatch config does not widen past it — so a larger number only costs reads.
         */
        private const val MAX_ATTEMPTS_SCANNED = 3

        /** R07-P2-04: App Check is installed once per process. */
        @Volatile
        private var appCheckInstalled = false

        /**
         * Resolve the worker KYC decision using the same field precedence as the server and rules:
         * a present canonical `status` wins even when blank or malformed; only an absent field may
         * fall back to the legacy `kycStatus` spelling. Decisions are exact machine vocabulary, so
         * whitespace and case variants must not be normalized into an approval.
         */
        internal fun workerKycStatusFromData(data: Map<String, Any?>?): String {
            if (data == null) return ""
            val decision = if (data.containsKey("status")) data["status"] else data["kycStatus"]
            return decision as? String ?: ""
        }

        /**
         * Decode the maintenance callable's response without turning a missing or malformed pause list
         * into a successful empty list. Empty is a meaningful "no active interruptions" response only
         * when the server supplied the expected list shape.
         */
        internal fun parseMaintenanceStatusResponse(data: Any?): MaintenanceView {
            val payload = data as? Map<*, *>
                ?: throw IllegalStateException("Invalid maintenance status response")
            val rawRows = payload["paused"] as? List<*>
                ?: throw IllegalStateException("Maintenance status response has no pause list")
            val canManage = payload["canManage"] as? Boolean
                ?: throw IllegalStateException("Maintenance status response has no management state")
            val rows = rawRows.map { raw ->
                val row = raw as? Map<*, *>
                    ?: throw IllegalStateException("Maintenance status contains an invalid pause")
                val capability = (row["capability"] as? String)?.takeIf { it.isNotBlank() }
                    ?: throw IllegalStateException("Maintenance status pause has no capability")
                val reason = (row["reason"] as? String)?.takeIf { it.isNotBlank() }
                    ?: throw IllegalStateException("Maintenance status pause has no reason")
                val rawExpectedEndAt = (row["expectedEndAt"] as? Number)?.toDouble()
                    ?.takeIf {
                        it.isFinite() && it >= 0.0 && it < Long.MAX_VALUE.toDouble() && it % 1.0 == 0.0
                    }
                    ?: throw IllegalStateException("Maintenance status pause has no valid expected return time")
                val expectedEndAt = rawExpectedEndAt.toLong()
                val overdue = row["overdue"] as? Boolean
                    ?: throw IllegalStateException("Maintenance status pause has no overdue state")
                MaintenancePause(
                    // The server omits window ids for customer accounts. The native service-status sheet
                    // is read-only and never displays or uses this optional operator handle.
                    windowId = row["windowId"] as? String ?: "",
                    capability = capability,
                    reason = reason,
                    expectedEndAt = expectedEndAt,
                    overdue = overdue
                )
            }
            return MaintenanceView(rows, canManage)
        }

        /**
         * F-14.1: the 10 MB ceiling `storage.rules` enforces on `avatars/{userId}` and `jobs/{jobId}`.
         * Kept in one place so the client check and the rule cannot disagree silently.
         */
        private const val MAX_IMAGE_BYTES = 10 * 1024 * 1024
        private const val MAX_PUBLIC_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024

        /**
         * SEC-003: the content type every image upload must DECLARE.
         *
         * `storage.rules` requires `request.resource.contentType.matches('image/.*')` on the identity
         * prefixes, and that condition is read from the upload itself. `putBytes(bytes)` with no
         * `StorageMetadata` sends `application/octet-stream`, so a rule written to demand an image
         * rejected the upload the rule exists to protect -- a worker could not submit verification at
         * all, and nothing in the app or in CI said why.
         *
         * `putFile(uri)` is not affected: it derives the type from the file. Only byte uploads need
         * this, and every byte upload in this class is an image (`.jpg` paths, image-checked bytes).
         */
        private const val IMAGE_CONTENT_TYPE = "image/jpeg"

        private fun imageMetadata(): StorageMetadata = StorageMetadata.Builder()
            .setContentType(IMAGE_CONTENT_TYPE)
            .build()

        /**
         * C2-1: Normalises user input to the E.164 form Firebase Phone Auth requires
         * (`+256772198420`). Ugandan input is accepted as `0XXXXXXXXX`, `XXXXXXXXX`,
         * `256XXXXXXXXX` or `+256XXXXXXXXX`; a number that cannot be resolved confidently
         * returns null so the caller fails closed instead of guessing a country.
         */
        fun toE164PhoneNumber(rawPhone: String, defaultCountryCode: String = "+256"): String? {
            val trimmed = rawPhone.trim()
            if (trimmed.isEmpty()) return null
            if (trimmed.any { !it.isDigit() && it != '+' && it !in " ()-" }) return null
            val digits = trimmed.filter { it.isDigit() }
            if (digits.length < 9 || digits.length > 15) return null
            val countryDigits = defaultCountryCode.filter { it.isDigit() }
            if (countryDigits.isEmpty()) return null
            return when {
                trimmed.startsWith("+") -> "+$digits"
                digits.startsWith(countryDigits) -> "+$digits"
                digits.startsWith("0") && digits.length >= 10 -> "+$countryDigits${digits.drop(1)}"
                !digits.startsWith("0") && digits.length in 9..10 -> "+$countryDigits$digits"
                else -> null
            }
        }

        /**
         * C2-1: Pure fail-closed gate for an OTP submission.
         *
         * Returns null only when a REAL Firebase phone verification is in flight — i.e. a
         * verification id from `onCodeSent` (with a well-formed 6-digit code) or an
         * auto-retrieved Play-Services credential. In every other case it returns the error
         * to surface, which is what makes "any six-digit code" impossible: without a pending
         * Firebase verification there is nothing to exchange for a credential.
         */
        fun phoneVerificationGateFailureReason(
            verificationId: String?,
            hasAutoCredential: Boolean,
            otpCode: String
        ): String? {
            if (verificationId.isNullOrBlank() && !hasAutoCredential) {
                return "Request a verification code first."
            }
            if (verificationId.isNullOrBlank()) return null // Play Services already verified the number.
            val code = otpCode.trim()
            if (code.length != 6 || code.any { !it.isDigit() }) {
                return "Enter the 6-digit code we sent to your phone."
            }
            return null
        }

        /** Maps a Firebase phone-auth failure to a message the UI can show. */
        private fun phoneAuthFailureMessage(error: Throwable): String = when (error) {
            is FirebaseAuthInvalidCredentialsException ->
                "That code is not valid. Check it and try again."
            is FirebaseAuthUserCollisionException ->
                "This phone number is already linked to another account. Sign in with that account instead."
            is FirebaseTooManyRequestsException ->
                "Too many verification attempts. Please wait a moment and try again."
            is FirebaseNetworkException ->
                "Check your internet connection and try again."
            else -> "Phone verification failed. Please try again."
        }
    }

        /**
         * R06-P2-05: why a re-authentication attempt failed. A wrong code and a session that
         * Firebase no longer accepts are different problems for the user, so they read differently.
         */
        private fun reauthFailureMessage(error: Throwable): String = when (error) {
            is FirebaseAuthInvalidCredentialsException -> "That code or Google account was not accepted. Try again."
            is FirebaseTooManyRequestsException -> "Too many attempts. Please wait a moment and try again."
            is FirebaseNetworkException -> "Check your internet connection and try again."
            is FirebaseAuthUserCollisionException -> "This sign-in belongs to another account. Use the account you are signed in with."
            else -> IdentityLinkRules.reauthMessage(error)
        }

        /** R06-P2-03: why linking a Google identity failed. */
        private fun identityLinkFailureMessage(error: Throwable): String = when (error) {
            is FirebaseNetworkException -> "Check your internet connection and try again."
            is FirebaseTooManyRequestsException -> "Too many attempts. Please wait a moment and try again."
            else -> "Google sign-in could not be linked. Please try again."
        }

    // ==================== C2-1: real phone verification state ====================

    /** Verification id returned by Firebase `onCodeSent`; null until a code is requested. */
    @Volatile
    private var pendingPhoneVerificationId: String? = null

    /** Account that requested a reauthentication code; null for ordinary sign-in. */
    @Volatile
    private var pendingReauthUid: String? = null

    /** E.164 number the pending verification was requested for (identity cross-check). */
    @Volatile
    private var pendingVerificationPhoneNumber: String? = null

    /**
     * C2-1: Drops any in-flight verification. Must be called whenever the flow is abandoned
     * (new code requested, sign-out, or a completed/failed verification) so a stale
     * verification id can never be replayed.
     */
    fun clearPendingPhoneVerification() {
        pendingPhoneVerificationId = null
        pendingReauthUid = null
        pendingVerificationPhoneNumber = null
    }

    private fun initializeFirebase(): Boolean {
        return try {
            val ready = if (context != null) {
                if (FirebaseApp.getApps(context).isEmpty()) {
                    FirebaseApp.initializeApp(context)
                }
                FirebaseApp.getApps(context).isNotEmpty()
            } else {
                FirebaseApp.getInstance() != null
            }
            if (ready) installAppCheck()
            ready
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "FirebaseApp initialization skipped: ${CrashSafeReporting.message(e)}")
            false
        }
    }

    /**
     * R07-P2-04: attest the app instance, not just the user.
     *
     * The server now enforces App Check on every callable, so without a provider every call would be
     * rejected. Play Integrity is used in release builds; debug builds use the debug provider, whose
     * token must be registered in the Firebase console (documented in `docs/`). A failure here is
     * logged without the token value and never crashes the app — the callable will then fail closed
     * with a clear message instead.
     */
    private fun installAppCheck() {
        if (appCheckInstalled) return
        try {
            val factory = if (BuildConfig.DEBUG) {
                com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory.getInstance()
            } else {
                com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory.getInstance()
            }
            com.google.firebase.appcheck.FirebaseAppCheck.getInstance()
                .installAppCheckProviderFactory(factory)
            appCheckInstalled = true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "App Check setup skipped: ${e.javaClass.simpleName}")
        }
    }

    private val auth: FirebaseAuth? by lazy {
        try {
            if (initializeFirebase()) FirebaseAuth.getInstance() else null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "FirebaseAuth unavailable: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    private val firestore: FirebaseFirestore? by lazy {
        try {
            if (initializeFirebase()) FirebaseFirestore.getInstance() else null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "FirebaseFirestore unavailable: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    private val storage: FirebaseStorage? by lazy {
        try {
            if (initializeFirebase()) FirebaseStorage.getInstance() else null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "FirebaseStorage unavailable: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * SEC-008: the proof-photo uploader, wired to this instance's Firebase handles so it shares the
     * one initialised app rather than building its own.
     */
    private val proofPhotoUploader: JobProofPhotoUploader by lazy {
        JobProofPhotoUploader(storage, firestore, auth, context?.contentResolver, MAX_IMAGE_BYTES)
    }

    private val _currentUserState = MutableStateFlow<FirebaseUser?>(null)
    val currentUserState: StateFlow<FirebaseUser?> = _currentUserState.asStateFlow()

    init {
        try {
            auth?.addAuthStateListener { firebaseAuth ->
                _currentUserState.value = firebaseAuth.currentUser
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Firebase Auth listener init: ${CrashSafeReporting.message(e)}")
        }
    }

    fun getCurrentUser(): FirebaseUser? {
        return try {
            auth?.currentUser
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            null
        }
    }

    /**
     * C2-1: Anonymous sign-in is NOT an authentication method for this app. It may only be used
     * for a throwaway guest context — never as a substitute for a successful phone verification,
     * and never to mint the identity that owns a profile/session (see `loginUser`).
     */
    suspend fun signInAnonymously(): FirebaseUser? {
        val authInstance = auth ?: return null
        return try {
            // C2 SAFEGUARD: never silently mint an anonymous identity while a real
            // Firebase user is already signed in — that would fork the UID and orphan
            // the durable users/{uid} record the rest of the flow depends on.
            authInstance.currentUser?.let {
                _currentUserState.value = it
                return it
            }
            val result = authInstance.signInAnonymously().await()
            _currentUserState.value = result.user
            result.user
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Anonymous sign-in: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    fun signOut() {
        try {
            // C2-1: an abandoned verification must never survive a sign-out.
            clearPendingPhoneVerification()
            auth?.signOut()
            _currentUserState.value = null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Sign out error: ${CrashSafeReporting.message(e)}")
        }
    }

    /** REM-024: true when the last sign-in is recent enough for a destructive action. */
    fun hasFreshAuthentication(maxAgeMs: Long = 5 * 60_000L): Boolean {
        val user = auth?.currentUser ?: return false
        val lastSignIn = user.metadata?.lastSignInTimestamp ?: return false
        return System.currentTimeMillis() - lastSignIn in 0..maxAgeMs
    }

    /**
     * REM-026: release escrow to the worker through the server callable.
     *
     * What this replaced: a hard-coded `Pair(false, "Payouts are unavailable pending payment safety
     * review.")`. It never made a network call and could not succeed, so every job the resident
     * completed logged "escrow release failed" and the worker was never paid -- the app displayed a
     * permanent, unexplained payment outage. Meanwhile `decideEscrowRelease`, the payout provider and
     * the `momo_payouts` record were all implemented server-side, and the callable was already in
     * `CallableContracts`. Only the client end was missing.
     *
     * Nothing about the money is supplied here: `REM-026` -- the client sends identifiers only, and the
     * amount, the wallet and the payee country code are derived server-side. A refusal (`REJECT`) comes
     * back as an `HttpsError` and becomes `(false, "<server's sentence>")`, which the caller shows
     * verbatim rather than inventing a reason.
     *
     * Returns the server's own message, never a constructed one: `alreadyReleased` is a success with
     * different words, and only the server knows which it is.
     */
    /**
     * T49: propose a change to the agreed price. The WORKER calls this; the resident decides it.
     *
     * Returns the revision id, or a message explaining the refusal -- the server's message, because "there
     * is already a change waiting" is something the worker needs to be told, not a generic failure.
     */
    suspend fun proposeRevision(
        jobId: String,
        reason: String,
        amountDelta: Long
    ): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("proposeRevision")
            .call(
                CallableContracts.payload(
                    "proposeRevision",
                    "jobId" to jobId,
                    "reason" to reason,
                    "amountDelta" to amountDelta
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val id = data["revisionId"] as? String
        Pair(id != null, if (id != null) "The resident has been asked to approve this change." else "The change was not submitted.")
    } catch (e: Exception) {
        Pair(false, CrashSafeReporting.message(e) ?: "The change was not submitted.")
    }

    /**
     * GAP-026 / D-2026-11-24-48: ask the SERVER what this job costs.
     *
     * Two things this method deliberately does not accept: a rate, and a fallback. There is no
     * `commissionBps` parameter because the server ignores any it is sent, and there is no "use the
     * local figure if this fails" branch because that is the behaviour the approved policy replaced.
     * A failure returns [ServerPricingResult.Refused] and the caller must show no price rather than a
     * different one.
     *
     * `laborTotal` and `materialsSubtotal` are the only inputs: they are the facts the server cannot
     * derive from anything it stores at quote time. Everything else -- both 5% charges, the customer
     * total, the worker net -- comes back from the server already computed.
     */
    suspend fun priceJobQuote(
        laborTotal: Long,
        materialsSubtotal: Long
    ): ServerPricingResult = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("priceJobQuote")
            .call(
                CallableContracts.payload(
                    "priceJobQuote",
                    "laborTotal" to laborTotal,
                    "materialsSubtotal" to materialsSubtotal
                )
            )
            .await()
        // A response that is missing a field, carries a non-integer, or fails its own arithmetic check
        // parses to null. That is a refusal, not a zero: showing a breakdown that does not add up
        // would quote a net figure the ledger will not pay.
        ServerPricing.parse(result.data)?.let { ServerPricingResult.Priced(it) }
            ?: ServerPricingResult.Refused("The server's price could not be verified. Nothing has been charged.")
    } catch (e: Exception) {
        ServerPricingResult.Refused(
            CrashSafeReporting.message(e) ?: "The price could not be confirmed. Nothing has been charged."
        )
    }

    /**
     * T49: the RESIDENT approves or rejects a proposed change. Only an approval makes it billable.
     */
    suspend fun decideRevision(
        jobId: String,
        revisionId: String,
        approve: Boolean
    ): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("decideRevision")
            .call(
                CallableContracts.payload(
                    "decideRevision",
                    "jobId" to jobId,
                    "revisionId" to revisionId,
                    "decision" to if (approve) "APPROVE" else "REJECT"
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val status = data["status"] as? String
        Pair(
            status == "APPROVED" || status == "REJECTED",
            if (status == "APPROVED") "You approved this change." else "You declined this change."
        )
    } catch (e: Exception) {
        Pair(false, CrashSafeReporting.message(e) ?: "The decision was not recorded.")
    }

    /**
     * T49: the invoice VIEW for a job. Never a file and never downloaded -- it carries the quote, every
     * revision and the total that may be paid, and the screen renders it where it is read.
     */
    suspend fun fetchJobInvoiceView(jobId: String): Map<String, Any> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("getJobInvoiceView")
            .call(CallableContracts.payload("getJobInvoiceView", "jobId" to jobId))
            .await()
        @Suppress("UNCHECKED_CAST")
        (result.data as? Map<String, Any>) ?: emptyMap()
    } catch (e: Exception) {
        emptyMap()
    }

    /**
     * T49: a worker's monthly earnings statement. A VIEW over settled jobs.
     *
     * `period` is `YYYY-MM`; omitted means the current month. There is deliberately no export: the
     * statement names what it excluded and why, and that context does not survive leaving the app.
     */
    suspend fun fetchMonthlyEarningsStatement(period: String? = null): Map<String, Any> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        // `period` is narrowed inside the branch so the Pair carries a String, not a String?. The vararg
        // is Pair<String, Any?>, which a Pair<String, String?> would not satisfy at the call site.
        val call: Map<String, Any> = if (period.isNullOrBlank()) {
            emptyMap()
        } else {
            CallableContracts.payload("getMonthlyEarningsStatement", "period" to period)
        }
        val result = functions.getHttpsCallable("getMonthlyEarningsStatement").call(call).await()
        @Suppress("UNCHECKED_CAST")
        (result.data as? Map<String, Any>) ?: emptyMap()
    } catch (e: Exception) {
        emptyMap()
    }

    /**
     * T43: file a bug report. Returns the reference number to show the person immediately.
     *
     * The diagnostics are built HERE, from a fixed allowlist, and sent as they are: the server filters
     * them again and redacts their values. Two layers on purpose -- this one means the app never *tries*
     * to send a token, and the server's means it does not matter if an older build does.
     */
    suspend fun submitBugReport(
        category: String,
        title: String,
        description: String,
        screen: String
    ): Pair<String?, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val diagnostics = mapOf(
            "appVersion" to BuildConfig.VERSION_NAME,
            "appBuild" to BuildConfig.VERSION_CODE.toString(),
            "androidVersion" to android.os.Build.VERSION.RELEASE.orEmpty(),
            "deviceModel" to android.os.Build.MODEL.orEmpty(),
            "screen" to screen,
            "locale" to java.util.Locale.getDefault().toString(),
            // `context` is nullable on this class (a service constructed without one is legal), so this is
            // guarded rather than forced. A missing low-memory hint is a diagnostic we do without; it is
            // not worth a crash inside the path that reports crashes.
            "isLowRamDevice" to (context
                ?.getSystemService(android.content.Context.ACTIVITY_SERVICE)
                ?.let { it as? android.app.ActivityManager }
                ?.isLowRamDevice == true)
        )
        val result = functions
            .getHttpsCallable("submitBugReport")
            .call(
                CallableContracts.payload(
                    "submitBugReport",
                    "category" to category,
                    "title" to title,
                    "description" to description,
                    "diagnostics" to diagnostics
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val reference = data["reference"] as? String
        if (reference != null) {
            Pair(reference, "Thanks. Your reference is $reference.")
        } else {
            // A 200 with no reference means no report was stored. Do not tell the person it was filed.
            Pair(null, "The report could not be filed. Please try again.")
        }
    } catch (e: Exception) {
        Pair(null, CrashSafeReporting.message(e) ?: "The report could not be filed.")
    }

    /**
     * T44: send a suggested improvement, returning the reference the person can quote.
     *
     * Same contract shape as [submitBugReport] and for the same reason: a null reference means NOTHING WAS
     * STORED. A 200 without one must never be shown as success -- the person would stop trying, and the
     * idea would be lost with a confirmation on screen saying otherwise.
     */
    suspend fun submitSuggestion(
        title: String,
        description: String,
        area: String,
        screen: String
    ): Pair<String?, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val diagnostics = mapOf(
            "appVersion" to BuildConfig.VERSION_NAME,
            "appBuild" to BuildConfig.VERSION_CODE.toString(),
            "androidVersion" to android.os.Build.VERSION.RELEASE.orEmpty(),
            "deviceModel" to android.os.Build.MODEL.orEmpty(),
            "screen" to screen,
            "locale" to java.util.Locale.getDefault().toString()
        )
        val result = functions
            .getHttpsCallable("submitSuggestion")
            .call(
                CallableContracts.payload(
                    "submitSuggestion",
                    "title" to title,
                    "description" to description,
                    "area" to area,
                    "diagnostics" to diagnostics
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val reference = data["reference"] as? String
        if (reference != null) {
            Pair(reference, "Thanks. Your reference is $reference.")
        } else {
            Pair(null, "The idea could not be recorded. Please try again.")
        }
    } catch (e: Exception) {
        Pair(null, CrashSafeReporting.message(e) ?: "The idea could not be recorded.")
    }

    /**
     * REM-132: call a support endpoint and reject malformed success payloads. The callable remains the
     * authorization boundary; this wrapper only gives the UI a typed, fail-closed response.
     */
    private suspend fun <T> callSupportTicket(
        name: String,
        payload: Map<String, Any>,
        parse: (Map<*, *>?) -> T?
    ): Result<T> = try {
        // Revalidate at the single network boundary too, so a future caller cannot pass an untyped map.
        val typedPayload = CallableContracts.payload(
            name,
            *payload.map { (field, value) -> field to (value as Any?) }.toTypedArray(),
        )
        val response = FirebaseFunctions.getInstance().getHttpsCallable(name).call(typedPayload).await()
        val data = response.data as? Map<*, *>
        val parsed = parse(data) ?: throw IllegalStateException("The support response was incomplete. Please retry.")
        Result.success(parsed)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        Result.failure(error)
    }

    suspend fun createSupportTicket(
        requestId: String,
        subject: String,
        description: String,
    ): Result<SupportTicketMutation> = callSupportTicket(
        "createSupportTicket",
        CallableContracts.payload(
            "createSupportTicket",
            "requestId" to requestId,
            "subject" to subject,
            "description" to description,
        ),
        SupportTicketPayloadParser::parseMutation,
    )

    suspend fun getMySupportTickets(): Result<SupportTicketList> = callSupportTicket(
        "getMySupportTickets",
        CallableContracts.payload("getMySupportTickets"),
        SupportTicketPayloadParser::parseList,
    )

    suspend fun getMySupportTicket(reference: String): Result<SupportTicketThread> = callSupportTicket(
        "getMySupportTicket",
        CallableContracts.payload("getMySupportTicket", "reference" to reference),
        SupportTicketPayloadParser::parseThread,
    )

    suspend fun replyToSupportTicket(
        reference: String,
        requestId: String,
        message: String,
    ): Result<SupportTicketMutation> = callSupportTicket(
        "replyToSupportTicket",
        CallableContracts.payload(
            "replyToSupportTicket",
            "reference" to reference,
            "requestId" to requestId,
            "message" to message,
        ),
        SupportTicketPayloadParser::parseMutation,
    )

    suspend fun getSupportTicketQueue(): Result<SupportTicketList> = callSupportTicket(
        "getSupportTicketQueue",
        CallableContracts.payload("getSupportTicketQueue"),
        SupportTicketPayloadParser::parseList,
    )

    suspend fun getSupportTicketDetails(reference: String): Result<SupportTicketThread> = callSupportTicket(
        "getSupportTicketDetails",
        CallableContracts.payload("getSupportTicketDetails", "reference" to reference),
        SupportTicketPayloadParser::parseThread,
    )

    suspend fun updateSupportTicket(
        reference: String,
        requestId: String,
        action: String,
        status: String? = null,
        message: String? = null,
    ): Result<SupportTicketMutation> = callSupportTicket(
        "updateSupportTicket",
        CallableContracts.payload(
            "updateSupportTicket",
            "reference" to reference,
            "requestId" to requestId,
            "action" to action,
            "status" to status,
            "message" to message,
        ),
        SupportTicketPayloadParser::parseMutation,
    )

    /**
     * T7: request account recovery. Works while SIGNED OUT -- that is the entire point.
     *
     * Returns a single message regardless of whether an account exists at that number. The client must not
     * add detail the server withheld, or it becomes the enumeration oracle the server avoids being.
     */
    suspend fun requestAccountRecovery(
        kind: String,
        claimedNumber: String,
        note: String
    ): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("requestAccountRecovery")
            .call(
                CallableContracts.payload(
                    "requestAccountRecovery",
                    "kind" to kind,
                    "claimedNumber" to claimedNumber,
                    "note" to note
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        Pair(
            data["received"] as? Boolean ?: false,
            data["message"] as? String ?: "Your request has been received."
        )
    } catch (e: Exception) {
        Pair(false, CrashSafeReporting.message(e) ?: "The request could not be filed.")
    }

    /**
     * Scenario 3: a worker has become incapacitated on a live job.
     *
     * WHY THE RESULT IS A TRIPLE AND NOT A BOOLEAN. The three things this returns answer three different
     * questions, and collapsing them would lose the one that matters most:
     *
     *   1. `filed`   -- did the server actually store a report? A refusal means the job is NOT paused and the
     *                   money is NOT frozen, so the screen must not say "we have paused this" on a false.
     *   2. `message` -- the server's own words, shown as given. It carries the emergency notice, and a client
     *                   that paraphrased it could soften "call an ambulance" into "help is on the way".
     *   3. `reportId`-- NULL WHEN NOTHING WAS FILED. `withdrawIncapacityReport` needs it, and a placeholder
     *                   id would produce a withdraw that silently does nothing.
     *
     * The note IS required, and the minimum is small on purpose: the server refuses under five characters
     * with the words "One word is enough", so the floor is a real word, not a paragraph. The sheet fills the
     * note from a one-tap chip so a person who can manage only a tap still sends something true. An earlier
     * draft of this comment said the note was optional and that an empty note was legitimate; the server
     * disagrees, and the server is right -- a report with no words leaves an operator nothing to act on.
     */
    suspend fun reportWorkerIncapacity(
        jobId: String,
        note: String
    ): Triple<Boolean, String, String?> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("reportWorkerIncapacity")
            .call(
                // ONLY the job and the note. The server derives the reporter's role from the job document;
                // sending one would be the client claiming an authority it does not have, and sending a
                // `preset` would be a field no code on the server reads.
                CallableContracts.payload(
                    "reportWorkerIncapacity",
                    "jobId" to jobId,
                    "note" to note
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val reportId = data["reportId"] as? String
        val message = data["residentMessage"] as? String
            ?: data["message"] as? String
            ?: "Your report has been received."
        // A 200 WITHOUT A REPORT ID MEANS NOTHING WAS STORED. Saying "paused" over a stored-nothing response
        // would stop the person trying again, which is the one failure this feature cannot afford.
        if (reportId == null) {
            Triple(false, "The report could not be filed. Please try again.", null)
        } else {
            Triple(true, message, reportId)
        }
    } catch (e: Exception) {
        Triple(false, CrashSafeReporting.message(e) ?: "The report could not be filed.", null)
    }

    /**
     * Scenario 3: undo a report the reporter raised by mistake.
     *
     * Only the reporter may withdraw -- the server decides that, and masks a stranger's attempt as
     * not-found. Other reports or uncertain history can keep the job frozen for review.
     */
    suspend fun withdrawIncapacityReport(reportId: String): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("withdrawIncapacityReport")
            .call(CallableContracts.payload("withdrawIncapacityReport", "reportId" to reportId))
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val message = data["message"] as? String ?: "The report has been withdrawn."
        Pair(data["success"] as? Boolean ?: false, message)
    } catch (e: Exception) {
        Pair(false, CrashSafeReporting.message(e) ?: "The report could not be withdrawn.")
    }

    /**
     * T46/T47: the flags and maintenance banner, for RENDERING.
     *
     * Deliberately returns a display view with no enforcement: every write re-decides on the server, so a
     * client that ignored this would still be refused. Reading it here only stops the app offering a
     * button that would fail.
     */
    suspend fun fetchOperationalStatus(): Map<String, Any> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions.getHttpsCallable("getOperationalStatus").call().await()
        @Suppress("UNCHECKED_CAST")
        (result.data as? Map<String, Any>) ?: emptyMap()
    } catch (e: Exception) {
        // Fail OPEN for display only: a banner that cannot be fetched must not make the app unusable, and
        // the server still refuses any write it should.
        emptyMap()
    }

    /**
     * Requirement 39: release escrow, optionally declaring why no photos were filed.
     *
     * `evidenceOverrideReason` is blank on the ordinary path, where the before/after pair exists and the
     * server's gate passes on its own. When it is supplied the server records it on the job -- an override
     * that left no trace would be indistinguishable from the missing check the gate replaces.
     */
    suspend fun releaseEscrowToWorker(
        jobId: String,
        workerId: String,
        evidenceOverrideReason: String = ""
    ): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val fields = mutableListOf<Pair<String, Any?>>("jobId" to jobId, "workerId" to workerId)
        if (evidenceOverrideReason.isNotBlank()) {
            fields.add("evidenceOverrideReason" to evidenceOverrideReason.trim())
        }
        val result = functions
            .getHttpsCallable("releaseEscrowToWorker")
            .call(CallableContracts.payload("releaseEscrowToWorker", *fields.toTypedArray()))
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        // The contract is the server's, read from `performEscrowRelease` in functions/src/index.ts:
        //   { success: true, payoutRef, message } and, when already paid, { alreadyReleased: true }.
        val succeeded = data["success"] as? Boolean ?: false
        val message = data["message"] as? String
        if (succeeded) {
            Pair(true, message ?: "Escrow released to the worker.")
        } else {
            // A 200 that does not say success is NOT a payment. Fail closed, like every money path.
            Pair(false, message ?: "The escrow release was not confirmed. Nothing was paid.")
        }
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.e("FirebaseService", "releaseEscrowToWorker failed: ${CrashSafeReporting.message(e)}")
        // REM-059: this is the class of failure a crash reporter exists for, and it would otherwise
        // never be seen. Nothing crashed: the callable threw, the user is shown a sentence, and a
        // worker is not paid. Crashlytics records only FATAL exceptions by default, so without this
        // the single most expensive handled failure in the app leaves no trace beyond one logcat line
        // on a device nobody is reading. The message is scrubbed by CrashReporting before upload.
        CrashReporting.recordNonFatal(e)
        CrashReporting.breadcrumb(Breadcrumb.PAYOUT_FAILED)
        // The server's refusal sentence is the useful one when it exists (an HttpsError carries it in
        // `message`); fall back to a fixed sentence that says the thing that matters -- nothing moved.
        Pair(false, e.message?.takeIf { it.isNotBlank() } ?: "Escrow release could not be completed. Nothing was paid.")
    }

    /**
     * REM-027: cancel a job on the SERVER, and find out what it costs.
     *
     * The bug this replaces: `SkillsExchangeRepository.cancelJob` wrote the status to the device's Room
     * database and never to Firestore, so the server kept the job live with the money still locked in
     * escrow. A resident with UGX 400,000 in escrow could tap Cancel, be told it worked, and have no
     * way to get the money back -- and the escrow monitor would then (correctly) report the job as
     * STUCK with nobody able to act on it.
     *
     * The server decides the case, the amount owed and who may release it. This returns the sentence
     * to show the user rather than inventing one, because the client cannot know whether a refund is
     * owed or whether an operator must release it.
     */
    suspend fun cancelJob(jobId: String, reason: String = ""): CancellationOutcome {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        return try {
            val result = functions
                .getHttpsCallable("cancelJob")
                .call(CallableContracts.payload("cancelJob", "jobId" to jobId, "reason" to reason))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            val succeeded = data["success"] as? Boolean ?: false
            if (!succeeded) {
                CancellationOutcome(false, null, "The job could not be cancelled.")
            } else {
                CancellationOutcome(
                    ok = true,
                    refundOwedUgx = (data["refundOwedUgx"] as? Number)?.toLong(),
                    message = data["message"] as? String ?: "The job was cancelled."
                )
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "cancelJob failed: ${CrashSafeReporting.message(e)}")
            // A handled failure on a money-adjacent path: nothing moved, and without this the only
            // record would be one logcat line on a device nobody is reading.
            CrashReporting.recordNonFatal(e)
            CancellationOutcome(
                ok = false,
                refundOwedUgx = null,
                message = e.message?.takeIf { it.isNotBlank() }
                    ?: "The cancellation did not reach the server. Nothing has been refunded or released."
            )
        }
    }

    /**
     * REM-024: revoke the account's refresh tokens server-side, and record when.
     *
     * AUDIT-R23: the previous wording here -- "so a copied session cannot outlive logout" -- claimed
     * more than the mechanism delivers. `revokeRefreshTokens` stops NEW tokens being minted; an ID
     * token already issued stays valid until it expires (up to an hour), and the Firestore/Storage
     * access it authorises keeps working. The server now also persists the revocation time and the
     * money-moving callables refuse a token older than it. Direct-SDK access cannot be withdrawn
     * before expiry on the client -- closing the app and clearing local data is what limits it.
     */

    /**
     * Exchange an SMS deep-link reference for the opportunity it names.
     *
     * Returns null on a refusal the server expresses as an error, and a [ResolvedOpportunityLink] with
     * a non-`ok` status otherwise — the distinction matters because the two have different meanings.
     * An exception is "we could not ask" (offline, unauthenticated); a `not_eligible` answer is "we
     * asked, and this link is not yours".
     *
     * Nothing about the link is logged: the reference is a bearer-ish string while it is live, and a
     * log line is the easiest place for one to outlive its 48-hour window.
     */
    suspend fun resolveOpportunityLink(reference: String): ResolvedOpportunityLink? {
        return try {
            // A local instance, matching every other callable here: `FirebaseService` is constructible
            // without Firebase for tests, so there is no field to hold one.
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("resolveOpportunityLink")
                .call(CallableContracts.payload("resolveOpportunityLink", "reference" to reference))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: return null
            ResolvedOpportunityLink(
                status = (data["status"] as? String).orEmpty(),
                jobId = (data["jobId"] as? String).orEmpty(),
                serviceLabel = (data["serviceLabel"] as? String).orEmpty(),
                areaLabel = (data["areaLabel"] as? String).orEmpty(),
                // Firestore/JSON numbers arrive as Long or Double depending on the platform; accept both
                // rather than assuming, because the wrong assumption here silently loses the budget.
                budgetUgx = (data["budgetUgx"] as? Number)?.toLong()
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "resolveOpportunityLink failed: ${e.javaClass.simpleName}")
            null
        }
    }

    suspend fun revokeMyTokens(reason: String = "LOGOUT"): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("revokeMyTokens")
                .call(CallableContracts.payload("revokeMyTokens", "reason" to reason))
                .await()
            true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "revokeMyTokens failed: ${CrashSafeReporting.message(e)}")
            false
        }
    }

    /**
     * R06-P2-01: deletes the Firebase Auth user. Call this ONLY after
     * [requestAccountDeletion] returned [AccountDeletionOutcome.Purged] — deleting the identity
     * first strips the only actor able to remove the remaining personal data.
     */
    suspend fun deleteCurrentUser(): Boolean {
        val authInstance = auth ?: return false
        return try {
            clearPendingPhoneVerification()
            val user = authInstance.currentUser
            user?.delete()?.await()
            _currentUserState.value = null
            true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Delete user error: ${CrashSafeReporting.message(e)}")
            false
        }
    }

    /**
     * R07-P2-01: register the job's doorstep PIN with the server.
     *
     * Only the resident who posted the job may do this (`setDoorstepPin` re-checks ownership). The
     * plaintext PIN is hashed server-side with a fresh salt and stored in `job_secrets/{jobId}`, a
     * collection no client can read. The call is idempotent while the job is unverified, so an
     * offline creation can register later.
     */
    suspend fun registerDoorstepPin(jobId: String, pin: String): Result<Unit> {
        if (!DoorstepPinRules.isWellFormed(pin)) {
            return Result.failure(Exception("The doorstep PIN must be exactly four digits."))
        }
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("setDoorstepPin")
                .call(CallableContracts.payload("setDoorstepPin", "jobId" to jobId, "pin" to pin))
                .await()
            Result.success(Unit)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "setDoorstepPin failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * D-2026-11-24-3: send the owner's explicit dispatch choice to the server.
     *
     * This method does not update the job document. Only the callable may set the authorization flag;
     * a timeout or malformed reply is returned as failure, not treated as a successful opt-in.
     */
    suspend fun setJobDispatchEnabled(jobId: String, enabled: Boolean): Result<Boolean> {
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("setJobDispatchEnabled")
                .call(CallableContracts.payload("setJobDispatchEnabled", "jobId" to jobId, "enabled" to enabled))
                .await()
            val data = result.data as? Map<*, *> ?: error("Matching response was malformed.")
            val recorded = data["enabled"] as? Boolean ?: error("Matching response omitted the recorded choice.")
            if (data["ok"] != true || recorded != enabled) {
                error("The server did not confirm the requested matching choice.")
            }
            Result.success(recorded)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "setJobDispatchEnabled failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * MATCH-003: the worker's availability decision, made on the server.
     *
     * Availability is consent, so the device does not write it. Going unavailable also erases the
     * stored position server-side; the client cannot promise that on its own.
     */
    suspend fun setMyAvailability(available: Boolean): Result<Boolean> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("setWorkerAvailability")
                .call(CallableContracts.payload("setWorkerAvailability", "available" to available))
                .await()
            val data = result.data as? Map<*, *>
            Result.success(data?.get("isAvailable") as? Boolean ?: available)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "setWorkerAvailability failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * REM-125: set a bounded pause using a duration; the backend derives its end from server time.
     * The provider document remains server-owned and the callable erases its previous location.
     */
    suspend fun setMyTemporaryUnavailability(durationMs: Long): Result<TemporaryAvailabilityPause> {
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("setWorkerTemporaryUnavailability")
                .call(CallableContracts.payload("setWorkerTemporaryUnavailability", "durationMs" to durationMs))
                .await()
            val data = result.data as? Map<*, *> ?: error("Temporary pause response was malformed.")
            val unavailableUntil = safeEpochMillis(data["unavailableUntil"])
                ?: error("Temporary pause response omitted its end time.")
            val serverNow = safeEpochMillis(data["serverNow"])
                ?: error("Temporary pause response omitted server time.")
            if (data["success"] != true || data["isAvailable"] != true) {
                error("Temporary pause was not accepted.")
            }
            Result.success(TemporaryAvailabilityPause(unavailableUntil, serverNow))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "setWorkerTemporaryUnavailability failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /** Read server-owned availability state so an active pause is restored after process restart. */
    suspend fun getMyAvailability(): Result<WorkerAvailabilitySnapshot> {
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("getWorkerAvailability")
                .call(CallableContracts.payload("getWorkerAvailability"))
                .await()
            val data = result.data as? Map<*, *> ?: error("Availability response was malformed.")
            val rawUntil = data["unavailableUntil"]
            val unavailableUntil = when (rawUntil) {
                null -> null
                else -> safeEpochMillis(rawUntil) ?: error("Availability response contained an invalid pause end.")
            }
            val serverNow = safeEpochMillis(data["serverNow"]) ?: System.currentTimeMillis()
            Result.success(
                WorkerAvailabilitySnapshot(
                    exists = data["exists"] as? Boolean ?: false,
                    isAvailable = data["isAvailable"] as? Boolean ?: false,
                    unavailableUntil = unavailableUntil,
                    serverNow = serverNow
                )
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "getWorkerAvailability failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * MATCH-003: publish a fix while available.
     *
     * The device sends its coordinates and accuracy; it never sends a timestamp the server would
     * use. `deviceReportedAt` is diagnostics only, and the server stamps freshness itself.
     * A refused fix is a `Result.failure`, not a silent success: appearing available with a
     * position nobody can dispatch to is worse than an error the worker can act on.
     */
    suspend fun publishMyLocation(
        latitude: Double,
        longitude: Double,
        accuracyMeters: Float?,
        deviceReportedAt: Long
    ): Result<Boolean> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("publishWorkerLocation")
                .call(
                    CallableContracts.payload(
                        "publishWorkerLocation",
                        "latitude" to latitude,
                        "longitude" to longitude,
                        "accuracyMeters" to accuracyMeters,
                        "deviceReportedAt" to deviceReportedAt
                    )
                )
                .await()
            Result.success(true)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "publishWorkerLocation failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * MATCH-011: the attempt document a push named, as the screen needs it.
     *
     * Read-only and deliberately narrow: the deadline and this worker's own response. The candidate
     * list is not read here -- knowing who else was contacted is not something a worker needs, and
     * the rules would have to grant it to the whole document to return it.
     */
    /**
     * MATCH-010: read the matching-relevant fields of one job.
     *
     * One document read. Returns null when the job is gone or Firestore is unavailable, which the
     * caller treats as "nothing to show" rather than inventing a state.
     */
    suspend fun loadJobMatchingSnapshot(jobId: String): JobMatchingSnapshot? {
        return try {
            val store = firestore ?: return null
            val doc = store.collection("jobs").document(jobId).get().await()
            if (!doc.exists()) return null
            JobMatchingSnapshot(
                jobId = jobId,
                status = doc.getString("status"),
                assignedProviderUid = doc.getString("assignedProviderUid"),
                assignedProviderName = doc.getString("assignedProviderName"),
                // Only an explicit `true` counts: a missing field means dispatch was never enabled,
                // and treating that as enabled is how a spinner appears on a job nobody is chasing.
                dispatchEnabled = doc.getBoolean("dispatchEnabled") == true,
                dispatchOutcome = doc.getString("dispatchOutcome")
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "loadJobMatchingSnapshot failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * The highest-numbered dispatch attempt for a job, or null when there is none.
     *
     * Attempt ids are `dispatch_{jobId}_{n}` and `n` counts up per dispatch round, so "newest" is "highest
     * n". A bounded loop rather than a query: the ids are deterministic, so there is no index to depend
     * on, and a query on a collection the rules do not let a worker list would fail anyway.
     *
     * Bounded at [MAX_ATTEMPTS_SCANNED] because an unbounded scan keyed on the client is exactly the
     * shape that turns a deep link into a read amplifier.
     */
    suspend fun latestAttemptNumberForJob(jobId: String): Int? {
        val store = firestore ?: return null
        var best: Int? = null
        for (n in 1..MAX_ATTEMPTS_SCANNED) {
            val exists = try {
                store.collection("dispatch_attempts")
                    .document("dispatch_${jobId}_$n")
                    .get()
                    .await()
                    .exists()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                // A permission denial here means this worker was not a candidate; stop rather than
                // hammering the same failing read.
                Log.w("FirebaseService", "attempt scan stopped: ${e.javaClass.simpleName}")
                break
            }
            if (!exists) continue
            best = n
        }
        return best
    }

    suspend fun loadDispatchAttempt(jobId: String, attemptNumber: Int): DispatchAttemptView? {
        return try {
            // `firestore` is nullable here (the service is constructible without Firebase for tests),
            // so an absent instance is "no attempt to show", not a crash on a background dispatcher.
            val store = firestore ?: return null
            val doc = store.collection("dispatch_attempts")
                .document("dispatch_${jobId}_$attemptNumber")
                .get()
                .await()
            if (!doc.exists()) return null
            val uid = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid
            val deadlineMs = (doc.get("deadline") as? com.google.firebase.Timestamp)?.toDate()?.time
            // `declinedUids` is the only response the attempt records; an acceptance closes the
            // attempt as FILLED and names the winner, which this worker can read as its own answer.
            val declined = (doc.get("declinedUids") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
            val winnerUid = doc.get("winnerUid") as? String
            val myResponse = when {
                uid == null -> null
                declined.contains(uid) -> "DECLINED"
                winnerUid == uid -> "ACCEPTED"
                else -> null
            }
            DispatchAttemptView(
                jobId = jobId,
                attemptNumber = attemptNumber,
                deadlineMs = deadlineMs,
                myResponse = myResponse
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "loadDispatchAttempt failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * MATCH-008/011: accept an opportunity.
     *
     * The client sends jobId and attemptNumber only. There is no workerUid in the payload: the server
     * takes the caller from the auth context, so a compromised client cannot name itself the winner.
     */
    suspend fun acceptDispatch(jobId: String, attemptNumber: Int): Result<Boolean> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("acceptDispatch")
                .call(
                    CallableContracts.payload(
                        "acceptDispatch",
                        "jobId" to jobId,
                        "attemptNumber" to attemptNumber
                    )
                )
                .await()
            Result.success(true)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "acceptDispatch failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * MATCH-011: decline an opportunity.
     *
     * Deliberately NOT wrapped in a retry. A decline that fails is better left to the window expiring
     * than surfaced as an error the worker retries -- and the server converges on a repeat anyway, so
     * the cost of a lost decline is one 25-second window, while the cost of a bad retry loop is a
     * worker fiddling with a button instead of looking for other work.
     *
     * Returns the server's view: whether this was the last outstanding answer, and who is left.
     * The screen must not guess either.
     */
    suspend fun declineDispatch(jobId: String, attemptNumber: Int): Result<DeclineOutcome> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("declineDispatch")
                .call(
                    CallableContracts.payload(
                        "declineDispatch",
                        "jobId" to jobId,
                        "attemptNumber" to attemptNumber
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            Result.success(
                DeclineOutcome(
                    declined = data?.get("declined") as? Boolean ?: false,
                    alreadyDeclined = data?.get("alreadyDeclined") as? Boolean ?: false,
                    closesAttempt = data?.get("closesAttempt") as? Boolean ?: false,
                    remainingCandidates = (data?.get("remainingCandidates") as? List<*>)
                        ?.mapNotNull { it as? String } ?: emptyList()
                )
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "declineDispatch failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * MATCH-003: tell the server the device can no longer produce a fix.
     *
     * Permission denial, revocation and GPS-off are not transient network errors: the server must
     * stop dispatching to this worker and erase the position it no longer has consent to hold.
     */
    suspend fun reportLocationFailure(failure: String): Result<Unit> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("reportWorkerLocationFailure")
                .call(CallableContracts.payload("reportWorkerLocationFailure", "failure" to failure))
                .await()
            Result.success(Unit)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "reportWorkerLocationFailure failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /**
     * R07-P2-01: ask the server to verify the PIN.
     *
     * The device no longer decides: it sends only the typed code, and the server compares it with the
     * stored hash, counts the attempt and locks after five. `Verified` is the only outcome that means
     * the job may start.
     */
    suspend fun verifyDoorstepPinWithServer(jobId: String, pin: String): DoorstepPinResult {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("verifyDoorstepPin")
                .call(CallableContracts.payload("verifyDoorstepPin", "jobId" to jobId, "pin" to pin))
                .await()
            DoorstepPinResult.Verified
        } catch (e: FirebaseFunctionsException) {
            val details = (e.details as? Map<*, *>)
                ?.entries
                ?.associate { (key, value) -> key.toString() to value }
                ?: emptyMap()
            DoorstepPinRules.outcomeOf(errorCode = e.code.name, message = e.message, details = details)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "verifyDoorstepPin failed: ${e.javaClass.simpleName}")
            DoorstepPinResult.Failed("We could not reach the server. Check your connection and try again.")
        }
    }

    /**
     * R10-P2-04: file the guarantor submission through the server.
     *
     * The records are no longer written from this device: uniqueness (the same person cannot guarantee
     * two accounts, a worker cannot guarantee themselves) can only be checked by an actor that sees
     * every submission. Photographs are uploaded first, to this account's private prefix; the
     * callable receives their paths and writes the rows, including the consent receipt it verifies
     * against `users/{uid}/guarantor_consents/{version}`.
     *
     * Fail closed: a rejection carries the server's own sentence, and a network failure is reported as
     * a failure — never as a filed submission.
     */
    suspend fun submitGuarantorVerification(
        guarantors: List<GuarantorEntity>,
        consentVersion: String,
        groupPhotoStoragePath: String
    ): GuarantorSubmissionOutcome {
        val callable = "submitGuarantorVerification"
        if (guarantors.size != GuarantorValidators.REQUIRED_GUARANTOR_COUNT) {
            return GuarantorSubmissionOutcome.Rejected("Two guarantors are required.")
        }
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val payload = guarantors.map { guarantor ->
                mapOf(
                    "id" to guarantor.id,
                    "fullName" to guarantor.fullName.trim(),
                    "nationalIdNumber" to guarantor.nationalIdNumber.trim(),
                    "phoneNumber" to guarantor.phoneNumber.trim(),
                    "relationship" to guarantor.relationship.trim(),
                    "district" to guarantor.district.trim(),
                    "guarantorPhotoStoragePath" to guarantor.guarantorPhotoStoragePath,
                    "workerWithGuarantorPhotoStoragePath" to guarantor.workerWithGuarantorPhotoStoragePath,
                    "consentProvided" to guarantor.consentProvided
                )
            }
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "guarantors" to payload,
                        "consentVersion" to consentVersion,
                        "groupPhotoStoragePath" to groupPhotoStoragePath
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            GuarantorSubmissionOutcome.Filed(
                status = data?.get("status") as? String ?: "PENDING_REVIEW",
                flags = (data?.get("flags") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
            )
        } catch (e: FirebaseFunctionsException) {
            val serverMessage = e.message?.takeIf { it.isNotBlank() }
            GuarantorSubmissionOutcome.Rejected(
                serverMessage ?: "We could not file your guarantors. Check the details and try again."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            GuarantorSubmissionOutcome.Rejected(
                "We could not reach the server, so nothing was submitted. Check your connection and try again."
            )
        }
    }

    /**
     * GAP-007: block a person. Returns null on success, or a message to show the user.
     *
     * A callable rather than a direct write because the record has to be written under the Admin
     * SDK: `blocked_users` is readable by its owner and writable by nobody, so the blocked party
     * cannot clear a block against themselves.
     */
    suspend fun blockUser(blockedUid: String, reason: String, note: String): String? =
        blockCall("blockUser", blockedUid) {
            CallableContracts.payload(
                "blockUser",
                "blockedUid" to blockedUid,
                "reason" to reason,
                "note" to note
            )
        }

    /** GAP-007: remove a block. Returns null on success, or a message to show the user. */
    suspend fun unblockUser(blockedUid: String): String? =
        blockCall("unblockUser", blockedUid) {
            CallableContracts.payload("unblockUser", "blockedUid" to blockedUid)
        }

    /**
     * Shared body of the two block callables.
     *
     * Both are "do it or explain", with no partial success to model, so they return a nullable
     * message rather than an outcome type. `CancellationException` is rethrown, as everywhere else in
     * this file: swallowing it would make a cancelled screen look like a failed block.
     */
    private suspend fun blockCall(
        callable: String,
        blockedUid: String,
        payload: () -> Map<String, Any>
    ): String? {
        if (blockedUid.isBlank()) return "We could not tell which person you meant."
        return try {
            com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(payload())
                .await()
            null
        } catch (e: FirebaseFunctionsException) {
            e.message?.takeIf { it.isNotBlank() } ?: "That did not work. Try again."
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            "We could not reach the server, so nothing changed."
        }
    }

    /**
     * REM-128: the message a report is about.
     *
     * Both halves are required. A job id alone would let a report name a conversation whose message
     * is not the one reported, and a message id alone would be ambiguous across jobs.
     */
    data class ReportedMessage(val jobId: String, val messageId: String)

    /**
     * R10-P2-02: file a report on the server, where an operator can see it.
     *
     * Returns the server's own acknowledgement (priority and response target) — the confirmation the
     * UI shows, rather than a local "thanks" for something no human will ever read.
     *
     * REM-128: [reportedMessage] names a specific message the report is ABOUT. The server does not
     * take the reporter's word for what it says: it re-reads the message from Firestore, checks the
     * reporter is a participant in that job, and replaces `subjectUid` with the message's real
     * `senderId`. So a message report can neither quote a message the reporter invents, nor point at
     * an innocent third party while carrying someone else's words as the evidence.
     *
     * The sender's name and uid are still sent, because they are what the moderation queue shows and
     * what the audit row is attributed to; the SERVER's reading is what the evidence row records.
     */
    suspend fun fileReport(
        subjectUid: String,
        subjectName: String,
        jobId: String,
        category: String,
        details: String,
        reportedMessage: ReportedMessage? = null
    ): ReportSubmissionOutcome {
        val callable = "fileReport"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val arguments = buildMap<String, Any> {
                put("subjectUid", subjectUid)
                put("subjectName", subjectName)
                put("jobId", jobId)
                put("category", category)
                put("details", details)
                // Absent, never a map of blanks: the server treats "no message" and "a message with
                // an empty id" differently, and only the first is a report about a person.
                if (reportedMessage != null) {
                    put(
                        "message",
                        mapOf(
                            "jobId" to reportedMessage.jobId,
                            "messageId" to reportedMessage.messageId
                        )
                    )
                }
            }
            val result = functions.getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, *arguments.toList().toTypedArray()))
                .await()
            val data = result.data as? Map<*, *>
            ReportSubmissionOutcome.Filed(
                reportId = data?.get("id") as? String ?: "",
                priority = data?.get("priority") as? String ?: "",
                message = data?.get("message") as? String
                    ?: "Report received. An operator will review it."
            )
        } catch (e: FirebaseFunctionsException) {
            ReportSubmissionOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "We could not file that report. Check the details and try again."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            ReportSubmissionOutcome.Rejected(
                "We could not reach the server, so the report was not filed."
            )
        }
    }

    /**
     * INCIDENT-01: file a safety incident on the server.
     *
     * The server owns the severity policy: HIGH can freeze a named account and CRITICAL also pages the
     * safety officer. A named account is accepted only when the authenticated reporter and subject are
     * verified participants in the referenced job; the client cannot assert that relationship. `severity`
     * and `type` pass through in the server's vocabulary rather than being mapped here.
     *
     * `subjectUid` and `jobId` are optional together: a person can still report a place or an unknown
     * person without triggering an account freeze.
     */
    suspend fun reportIncident(
        type: String,
        severity: String,
        narrative: String,
        subjectUid: String? = null,
        jobId: String? = null
    ): IncidentSubmissionOutcome {
        val callable = "reportIncident"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    // `payload` drops null fields, so an absent subject is absent rather than present
                    // and empty -- the server reads "no subjectUid" as "the place, not a person".
                    CallableContracts.payload(
                        callable,
                        "type" to type,
                        "severity" to severity,
                        "narrative" to narrative,
                        "subjectUid" to subjectUid,
                        "jobId" to jobId
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            IncidentSubmissionOutcome.Filed(
                incidentId = data?.get("incidentId") as? String ?: "",
                immediateAction = data?.get("immediateAction") as? String ?: "NONE",
                message = data?.get("message") as? String
                    ?: "Your report is recorded. Our safety team will review it."
            )
        } catch (e: FirebaseFunctionsException) {
            IncidentSubmissionOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "We could not file that report. Check the details and try again."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            IncidentSubmissionOutcome.Rejected(
                "We could not reach the server, so the report was not filed. If you are in danger, call the police."
            )
        }
    }

    /** The outcome of appealing a safety decision, in the three shapes the screen renders. */
    sealed class AppealOutcome {
        data class Filed(val appealRef: String, val message: String) : AppealOutcome()
        data class Rejected(val reason: String) : AppealOutcome()
    }

    /** A restriction and the authenticated subject's own appeal status. */
    data class SafetyRestrictionRow(
        val enforcementRef: String,
        val action: String,
        val policyRef: String,
        val issuedAt: Long,
        val expiresAt: Long?,
        val active: Boolean,
        val revokedCapabilities: List<String>,
        val appealable: Boolean,
        val appealStatus: String,
        val appealRef: String?,
        val appealDeadline: Long?,
        val appealOutcome: String?,
        val appealRationale: String?,
        val canAppeal: Boolean
    )

    /**
     * Requirement 48: load restriction references and appeal outcomes for the signed-in subject only.
     *
     * The caller sends no target UID. The server derives it from Firebase Auth, returns a deliberately
     * small projection, and exposes a submitted rationale only back to the person who wrote the appeal.
     */
    suspend fun getMySafetyRestrictions(): Result<List<SafetyRestrictionRow>> {
        val callable = "getMySafetyRestrictions"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(CallableContracts.payload(callable))
                .await()
            val data = result.data as? Map<*, *>
                ?: throw IllegalStateException("The restriction response was malformed.")
            val rawRows = data["rows"] as? List<*>
                ?: throw IllegalStateException("The restriction list was not returned.")
            val rows = rawRows.map { raw ->
                val row = raw as? Map<*, *>
                    ?: throw IllegalStateException("A restriction row was malformed.")
                SafetyRestrictionRow(
                    enforcementRef = row["enforcementRef"] as? String
                        ?: throw IllegalStateException("A restriction reference was missing."),
                    action = row["action"] as? String ?: "UNKNOWN",
                    policyRef = row["policyRef"] as? String ?: "",
                    issuedAt = (row["issuedAt"] as? Number)?.toLong() ?: 0L,
                    expiresAt = (row["expiresAt"] as? Number)?.toLong(),
                    active = row["active"] as? Boolean ?: false,
                    revokedCapabilities = (row["revokedCapabilities"] as? List<*>)
                        .orEmpty().filterIsInstance<String>(),
                    appealable = row["appealable"] as? Boolean ?: false,
                    appealStatus = row["appealStatus"] as? String ?: "NOT_SUBMITTED",
                    appealRef = row["appealRef"] as? String,
                    appealDeadline = (row["appealDeadline"] as? Number)?.toLong(),
                    appealOutcome = row["appealOutcome"] as? String,
                    appealRationale = row["appealRationale"] as? String,
                    canAppeal = row["canAppeal"] as? Boolean ?: false
                )
            }
            Result.success(rows)
        } catch (e: FirebaseFunctionsException) {
            Result.failure(IllegalStateException(e.message ?: "Could not load your restrictions."))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so your restriction list is not loaded."))
        }
    }

    /**
     * Requirement 48: appeal a safety restriction.
     *
     * The server verifies that the caller is the subject and writes the appeal with its audit record in one
     * transaction. The reference is selected from the caller's own restriction list or entered manually; this
     * client never guesses it.
     */
    suspend fun appealSafetyDecision(
        enforcementRef: String,
        statement: String? = null
    ): AppealOutcome {
        val callable = "appealSafetyDecision"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "enforcementRef" to enforcementRef,
                        "statement" to statement?.takeIf { it.isNotBlank() }
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            AppealOutcome.Filed(
                appealRef = data?.get("appealRef") as? String ?: "",
                message = data?.get("message") as? String
                    ?: "Your appeal is recorded. Someone who was not involved will review it."
            )
        } catch (e: FirebaseFunctionsException) {
            AppealOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "We could not send that appeal. Check the reference and try again."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            // Never claim an appeal was sent when it was not: the person is relying on this to lift a freeze,
            // and a false confirmation would make them wait for a review that is not happening.
            AppealOutcome.Rejected(
                "We could not reach the server, so your appeal was NOT sent. Try again when you have a connection."
            )
        }
    }

    /** One row of the operator's safety-appeal queue, as the server projected it. */
    data class AppealQueueRow(
        val appealRef: String,
        val enforcementRef: String,
        val submittedAt: Long,
        val deadline: Long,
        val msRemaining: Long,
        val expired: Boolean,
        /** The server already decided this operator may not act; the row states why. */
        val actionable: Boolean,
        val blockedReason: String
    )

    /**
     * Item C: a capability that is paused right now.
     *
     * `overdue` is the field that matters: a window that promised to be over and is not is the one
     * everybody has stopped thinking about, and it is the one an operator most needs to see.
     */
    data class MaintenancePause(
        val windowId: String,
        val capability: String,
        val reason: String,
        val expectedEndAt: Long,
        val overdue: Boolean
    )

    /**
     * Item C: what is paused, and whether THIS account may change it.
     *
     * `canManage` is the server's answer. The first draft inferred it from "the response contains window
     * ids", which happened to work but meant the phone was reasoning about authorisation from the shape of
     * a payload -- and an empty list made it guess `true`.
     */
    data class MaintenanceView(val pauses: List<MaintenancePause>, val canManage: Boolean)

    /** Item C: what is paused across the platform. Readable by any signed-in account. */
    suspend fun getMaintenanceStatus(): Result<MaintenanceView> {
        val callable = "getMaintenanceStatus"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable).call(CallableContracts.payload(callable)).await()
            Result.success(parseMaintenanceStatusResponse(result.data))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // A missing status response is not proof that the platform is clear. Keep it as a failure so
            // the read-only status screen can show "unknown" rather than an unsafe false all-clear.
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /** Item C: pause a capability. Returns the window id, which is what reopens it. */
    suspend fun enterMaintenanceMode(
        capability: String,
        reason: String,
        expectedEndAt: Long
    ): Pair<Boolean, String> {
        val callable = "enterMaintenanceMode"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "capability" to capability,
                        "reason" to reason.trim(),
                        "expectedEndAt" to expectedEndAt
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            val id = data?.get("windowId") as? String ?: ""
            Pair(true, "$id|${data?.get("message") as? String ?: "Paused."}")
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            // The server's message is the useful one: it explains the emergency refusal or names what to fix.
            Pair(false, CrashSafeReporting.message(e) ?: "The switch was not thrown.")
        }
    }

    /** Item C: reopen a capability. */
    suspend fun exitMaintenanceMode(windowId: String): Pair<Boolean, String> {
        val callable = "exitMaintenanceMode"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "windowId" to windowId))
                .await()
            Pair(true, "Reopened.")
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Pair(false, CrashSafeReporting.message(e) ?: "It was not reopened.")
        }
    }

    /**
     * Requirement 39: what completion evidence exists for a job.
     *
     * `canRelease` is the SERVER's answer, computed with the same predicate the release path enforces, and
     * is rendered as given. A screen that recomputed it would eventually offer a release the server
     * refuses -- and on this screen that means a resident pressing a button and being told no about their
     * own money.
     */
    data class JobEvidence(
        val state: String,
        val complete: Boolean,
        val description: String,
        val canRelease: Boolean,
        val beforePath: String,
        val afterPath: String
    )

    suspend fun getJobEvidence(jobId: String): JobEvidence? {
        val callable = "getJobEvidence"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "jobId" to jobId))
                .await()
            val data = result.data as? Map<*, *> ?: return null
            JobEvidence(
                state = data["state"] as? String ?: "UNEVIDENCED",
                complete = data["complete"] as? Boolean ?: false,
                description = data["description"] as? String ?: "",
                canRelease = data["canRelease"] as? Boolean ?: false,
                beforePath = data["before"] as? String ?: "",
                afterPath = data["after"] as? String ?: ""
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Null means "not known", never "no evidence". A screen must not tell a resident their worker
            // filed nothing because the network was down.
            Log.d("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * Requirement 40: a worker's performance record.
     *
     * `completionPercent` is NULL until there is enough evidence for it to mean anything, and `ratingAverage`
     * is NULL for a worker nobody has rated. Both are null rather than zero on purpose: `0.0` is
     * indistinguishable from "rated badly" and "new", and this market's best workers are the ones most
     * likely to be new.
     */
    data class WorkerPerformance(
        val completed: Int,
        val cancelledByWorker: Int,
        val cancelledByCustomer: Int,
        val completionShown: Boolean,
        val completionPercent: Int?,
        val completionNote: String,
        val ratingAverage: Double?,
        val ratingCount: Int,
        val isNew: Boolean,
        val scope: String
    )

    suspend fun getWorkerPerformance(workerUid: String): WorkerPerformance? {
        val callable = "getWorkerPerformance"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "workerUid" to workerUid))
                .await()
            val data = result.data as? Map<*, *> ?: return null
            if (data["workerUid"] != workerUid) return null

            fun nonNegativeInt(value: Any?): Int? {
                val number = value as? Number ?: return null
                val numeric = number.toDouble()
                if (!numeric.isFinite() || numeric < 0.0 || numeric > Int.MAX_VALUE.toDouble() || numeric % 1.0 != 0.0) {
                    return null
                }
                return numeric.toInt()
            }

            // Missing counts must not become fabricated zeros. The callable contract returns these
            // fields even when their values genuinely are zero; a partial/malformed response is absent.
            val completed = nonNegativeInt(data["completed"]) ?: return null
            val cancelledByWorker = nonNegativeInt(data["cancelledByWorker"]) ?: return null
            val cancelledByCustomer = nonNegativeInt(data["cancelledByCustomer"]) ?: return null
            val completion = data["completion"] as? Map<*, *> ?: return null
            val completionShown = completion["shown"] as? Boolean ?: return null
            val completionPercentValue = completion["percent"]
            val completionPercent = if (completionPercentValue == null) {
                null
            } else {
                nonNegativeInt(completionPercentValue)?.takeIf { it <= 100 } ?: return null
            }
            if (completionShown && completionPercent == null) return null
            val completionNote = completion["notEnoughEvidence"] as? String ?: return null

            val rating = data["rating"] as? Map<*, *> ?: return null
            val ratingAverageValue = rating["average"]
            val ratingAverage = if (ratingAverageValue == null) {
                null
            } else {
                (ratingAverageValue as? Number)?.toDouble()
                    ?.takeIf { it.isFinite() && it in 1.0..5.0 } ?: return null
            }
            val ratingCount = nonNegativeInt(rating["count"]) ?: return null
            val isNew = rating["isNew"] as? Boolean ?: return null
            val scope = data["scope"] as? String ?: return null
            val boundedScope = "a sample of up to 500 decided jobs"
            if (scope != "every decided job" && scope != boundedScope) return null
            if (scope == boundedScope &&
                completed.toLong() + cancelledByWorker + cancelledByCustomer > 500L
            ) return null

            WorkerPerformance(
                completed = completed,
                cancelledByWorker = cancelledByWorker,
                cancelledByCustomer = cancelledByCustomer,
                completionShown = completionShown,
                completionPercent = completionPercent,
                completionNote = completionNote,
                ratingAverage = ratingAverage,
                ratingCount = ratingCount,
                isNew = isNew,
                scope = scope
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Null, never a fabricated number. A card with no record is honest; a card showing 0% is a
            // claim about a worker that this device did not receive from the server.
            Log.d("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            null
        }
    }

    private fun publicNumber(value: Any?): Double? = (value as? Number)?.toDouble()?.takeIf { it.isFinite() }

    private fun publicLong(value: Any?): Long? {
        val number = publicNumber(value) ?: return null
        if (number < 0.0 || number > Long.MAX_VALUE.toDouble() || number % 1.0 != 0.0) return null
        return number.toLong()
    }

    private fun <T> decodePublicField(raw: Any?, parse: (Any?) -> T?): PublicField<T>? {
        val map = raw as? Map<*, *> ?: return null
        if (!map.containsKey("value")) return null
        val rawValue = map["value"]
        val value = if (rawValue == null) null else parse(rawValue) ?: return null
        val freshness = when (map["freshness"] as? String) {
            "CURRENT" -> PublicField.Freshness.CURRENT
            "STALE" -> PublicField.Freshness.STALE
            "UNKNOWN" -> PublicField.Freshness.UNKNOWN
            else -> return null
        }
        val source = map["source"] as? String
        if (map["source"] != null && source == null) return null
        val sourceUpdatedAt = if (map["sourceUpdatedAt"] == null) null else publicLong(map["sourceUpdatedAt"]) ?: return null
        val visibility = map["visibility"] as? String ?: return null
        val privacy = map["privacy"] as? String ?: return null
        return PublicField(value, source, sourceUpdatedAt, freshness, visibility, privacy)
    }

    private fun parsePublicServiceSkill(raw: Any?): PublicProviderSkill? {
        val map = raw as? Map<*, *> ?: return null
        val id = map["id"] as? String ?: return null
        val name = map["name"] as? String ?: return null
        val category = map["category"] as? String ?: return null
        val family = map["skillFamily"] as? String ?: return null
        val verified = decodePublicField(map["verification"]) { it as? Boolean } ?: return null
        val licensed = decodePublicField(map["licensedTrade"]) { it as? Boolean } ?: return null
        val price = decodePublicField(map["publishedPriceMinor"]) { publicLong(it) } ?: return null
        val unit = decodePublicField(map["publishedPriceUnit"]) { it as? String } ?: return null
        return PublicProviderSkill(id, name, category, family, verified, licensed, price, unit)
    }

    private fun isPublicGridCentre(coordinate: Double): Boolean {
        val gridIndex = kotlin.math.round((coordinate - 0.025) / 0.05)
        return kotlin.math.abs(coordinate - (gridIndex * 0.05 + 0.025)) <= 0.001
    }

    private suspend fun parsePublicProviderEntry(raw: Any?): PublicProviderDirectoryEntry? {
        val map = raw as? Map<*, *> ?: return null
        val uid = map["uid"] as? String ?: return null
        val publishedAt = publicLong(map["publishedAt"]) ?: return null
        val displayName = decodePublicField(map["displayName"]) { it as? String } ?: return null
        val category = decodePublicField(map["category"]) { it as? String } ?: return null
        val tagline = decodePublicField(map["tagline"]) { it as? String } ?: return null
        val bio = decodePublicField(map["bio"]) { it as? String } ?: return null
        val serviceArea = decodePublicField(map["serviceArea"]) { value ->
            val rows = value as? List<*> ?: return@decodePublicField null
            if (rows.any { it !is String }) null else rows.filterIsInstance<String>()
        } ?: return null
        val rawPhotoPath = decodePublicField(map["photoStoragePath"]) { it as? String } ?: return null
        val photoUrl = if (rawPhotoPath.value != null && rawPhotoPath.freshness == PublicField.Freshness.CURRENT &&
            rawPhotoPath.visibility == "PUBLIC_PROFILE" &&
            Regex("^public_provider_photos/${Regex.escape(uid)}/[A-Za-z0-9_-]{20,80}\\.(jpg|png|webp)$").matches(rawPhotoPath.value)
        ) {
            val resolved = runCatching {
                storage?.reference?.child(rawPhotoPath.value)?.downloadUrl?.await()?.toString()
            }.getOrNull()
            rawPhotoPath.copy(value = resolved)
        } else rawPhotoPath.copy(value = null)
        val rawLocation = decodePublicField(map["mapLocation"]) { value ->
            val location = value as? Map<*, *> ?: return@decodePublicField null
            val latitude = publicNumber(location["latitude"]) ?: return@decodePublicField null
            val longitude = publicNumber(location["longitude"]) ?: return@decodePublicField null
            if (latitude !in -90.0..90.0 || longitude !in -180.0..180.0 ||
                !isPublicGridCentre(latitude) || !isPublicGridCentre(longitude)
            ) null else PublicProviderMapLocation(latitude, longitude)
        } ?: return null
        val mapLocation = if (rawLocation.visibility == "PUBLIC_APPROXIMATE_LOCATION" &&
            rawLocation.freshness == PublicField.Freshness.CURRENT
        ) rawLocation else rawLocation.copy(value = null)
        val identityVerified = decodePublicField(map["identityVerified"]) { it as? Boolean } ?: return null
        val skills = decodePublicField(map["skills"]) { value ->
            val rows = value as? List<*> ?: return@decodePublicField null
            val parsed = rows.map { parsePublicServiceSkill(it) ?: return@decodePublicField null }
            parsed
        } ?: return null
        val distance = decodePublicField(map["distanceKm"]) { publicNumber(it)?.takeIf { number -> number >= 0.0 } } ?: return null
        val average = decodePublicField(map["ratingAverage"]) { publicNumber(it)?.takeIf { number -> number in 1.0..5.0 } } ?: return null
        val reviewCount = decodePublicField(map["reviewCount"]) { publicLong(it)?.takeIf { number -> number <= Int.MAX_VALUE }?.toInt() } ?: return null
        val completed = decodePublicField(map["completedJobs"]) { publicLong(it)?.takeIf { number -> number <= Int.MAX_VALUE }?.toInt() } ?: return null
        val available = decodePublicField(map["availableNow"]) { it as? Boolean } ?: return null
        val startingPrice = decodePublicField(map["publishedStartingPrice"]) { value ->
            val price = value as? Map<*, *> ?: return@decodePublicField null
            val minor = publicLong(price["priceMinor"])?.takeIf { it > 0L } ?: return@decodePublicField null
            val unit = price["unit"] as? String ?: return@decodePublicField null
            PublicProviderPrice(minor, unit)
        } ?: return null
        return PublicProviderDirectoryEntry(
            uid, publishedAt, displayName, category, tagline, bio, serviceArea, photoUrl, mapLocation,
            identityVerified, skills, distance, average, reviewCount, completed, available, startingPrice
        )
    }

    private fun publicOriginFields(latitude: Double?, longitude: Double?): List<Pair<String, Any?>> {
        if (latitude == null || longitude == null || !latitude.isFinite() || !longitude.isFinite() ||
            latitude !in -90.0..90.0 || longitude !in -180.0..180.0
        ) return emptyList()
        return listOf("originLatitude" to latitude, "originLongitude" to longitude)
    }

    /** A bounded current page. Null means the server response was not confirmed or was malformed. */
    suspend fun getPublicProviderDirectory(
        afterUid: String? = null,
        limit: Int = 30,
        originLatitude: Double? = null,
        originLongitude: Double? = null
    ): PublicProviderDirectoryPage? {
        val callable = "getPublicProviderDirectory"
        return try {
            val fields = mutableListOf<Pair<String, Any?>>("limit" to limit.coerceIn(1, 30))
            afterUid?.takeIf { it.isNotBlank() }?.let { fields += "afterUid" to it }
            fields += publicOriginFields(originLatitude, originLongitude)
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, *fields.toTypedArray()))
                .await()
            val data = result.data as? Map<*, *> ?: return null
            val rawProviders = data["providers"] as? List<*> ?: return null
            val providers = rawProviders.map { parsePublicProviderEntry(it) ?: return null }
            val serverNow = publicLong(data["serverNow"]) ?: return null
            val scanned = publicLong(data["scanned"])?.takeIf { it <= Int.MAX_VALUE }?.toInt() ?: return null
            val pageLimit = publicLong(data["pageLimit"])?.takeIf { it in 1L..30L }?.toInt() ?: return null
            val cursor = data["nextCursor"] as? String
            if (data["nextCursor"] != null && cursor.isNullOrBlank()) return null
            PublicProviderDirectoryPage(providers, cursor, serverNow, scanned, pageLimit)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable unavailable: ${e.javaClass.simpleName}")
            null
        }
    }

    /** Load the one public projection plus an anonymous rating breakdown and consented review text. */
    suspend fun getPublicProviderProfile(
        providerUid: String,
        originLatitude: Double? = null,
        originLongitude: Double? = null
    ): PublicProviderProfileDetails? {
        val callable = "getPublicProviderProfile"
        return try {
            val fields = mutableListOf<Pair<String, Any?>>("providerUid" to providerUid)
            fields += publicOriginFields(originLatitude, originLongitude)
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, *fields.toTypedArray()))
                .await()
            val data = result.data as? Map<*, *> ?: return null
            val provider = parsePublicProviderEntry(data["provider"]) ?: return null
            val breakdown = data["ratingBreakdown"] as? Map<*, *> ?: return null
            val rawStars = breakdown["stars"] as? Map<*, *> ?: return null
            val stars = (1..5).associateWith { star ->
                decodePublicField(rawStars[star.toString()]) { publicLong(it)?.takeIf { count -> count <= Int.MAX_VALUE }?.toInt() }
                    ?: return null
            }
            val total = decodePublicField(breakdown["total"]) { publicLong(it)?.takeIf { count -> count <= Int.MAX_VALUE }?.toInt() }
                ?: return null
            val scope = breakdown["scope"] as? String ?: return null
            val rawReviews = data["reviews"] as? List<*> ?: return null
            val reviews = rawReviews.map { raw ->
                val row = raw as? Map<*, *> ?: return null
                val publicId = row["publicReviewId"] as? String ?: return null
                if (!Regex("^[A-Za-z0-9_-]{20,80}$").matches(publicId)) return null
                val reviewStars = publicLong(row["stars"])?.takeIf { it in 1L..5L }?.toInt() ?: return null
                val text = row["text"] as? String ?: return null
                if (text.isBlank() || text.length > 1_000) return null
                val createdAt = publicLong(row["createdAt"])?.takeIf { it > 0L } ?: return null
                val provenance = row["provenance"] as? Map<*, *> ?: return null
                val freshness = if (provenance["freshness"] == "CURRENT") PublicField.Freshness.CURRENT else return null
                val visibility = provenance["visibility"] as? String ?: return null
                val privacy = provenance["privacy"] as? String ?: return null
                val source = provenance["source"] as? String ?: return null
                if (visibility != "PUBLIC_REVIEW" || source != "ratings.publiclySharedReview" || privacy.isBlank()) return null
                // GAP-013: an invalid optional response is omitted rather than failing the whole
                // profile -- the review itself was already validated above. The server is the
                // only writer, so this only ever guards a malformed payload.
                val providerResponse = (row["providerResponse"] as? String)
                    ?.takeIf { it.isNotBlank() && it.length <= 1_000 }
                val providerResponseAt = publicLong(row["providerResponseAt"])
                    ?.takeIf { it >= createdAt }
                PublicProviderReview(
                    publicId, reviewStars, text, createdAt, source, freshness, visibility, privacy,
                    providerResponse = if (providerResponse != null && providerResponseAt != null) providerResponse else null,
                    providerResponseAtMillis = if (providerResponse != null && providerResponseAt != null) providerResponseAt else null
                )
            }
            val limitedTo = publicLong(data["reviewsLimitedTo"])?.takeIf { it in 1L..100L }?.toInt() ?: return null
            val serverNow = publicLong(data["serverNow"]) ?: return null
            PublicProviderProfileDetails(provider, PublicRatingBreakdown(stars, total, scope), reviews, limitedTo, serverNow)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable unavailable: ${e.javaClass.simpleName}")
            null
        }
    }

    /** Owner-only read of the profile draft. A null Result value means no saved profile; failure stays distinct. */
    suspend fun getMyPublicProviderProfile(): Result<PublicProviderProfileDraft?> {
        val callable = "getMyPublicProviderProfile"
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable))
                .await()
            val data = result.data as? Map<*, *> ?: return Result.failure(IllegalStateException("Malformed profile response"))
            val profile = data["profile"] as? Map<*, *> ?: return Result.success(null)
            val displayName = profile["displayName"] as? String ?: return Result.failure(IllegalStateException("Profile name is missing"))
            val category = profile["category"] as? String ?: return Result.failure(IllegalStateException("Profile category is missing"))
            val tagline = profile["tagline"] as? String ?: return Result.failure(IllegalStateException("Profile tagline is missing"))
            val bio = profile["bio"] as? String ?: return Result.failure(IllegalStateException("Profile bio is missing"))
            val serviceAreaRaw = profile["serviceArea"] as? List<*> ?: return Result.failure(IllegalStateException("Service area is malformed"))
            if (serviceAreaRaw.any { it !is String }) return Result.failure(IllegalStateException("Service area is malformed"))
            val servicesRaw = profile["services"] as? List<*> ?: return Result.failure(IllegalStateException("Services are malformed"))
            val services = servicesRaw.map { raw ->
                val row = raw as? Map<*, *> ?: return Result.failure(IllegalStateException("Service offer is malformed"))
                val id = row["serviceId"] as? String ?: return Result.failure(IllegalStateException("Service id is missing"))
                val price = if (row["priceMinor"] == null) null else publicLong(row["priceMinor"]) ?: return Result.failure(IllegalStateException("Service price is malformed"))
                val unit = row["priceUnit"] as? String
                PublicProviderServiceOfferDraft(id, price, unit)
            }
            val distanceConsent = profile["showApproximateDistance"] as? Boolean ?: return Result.failure(IllegalStateException("Distance consent is missing"))
            val mapConsent = profile["showApproximateMapLocation"] as? Boolean ?: false
            val photoStoragePath = profile["photoStoragePath"] as? String
            val publishPhoto = profile["publishPhoto"] as? Boolean ?: false
            if (publishPhoto && photoStoragePath.isNullOrBlank()) return Result.failure(IllegalStateException("Published photo path is missing"))
            val published = profile["published"] as? Boolean ?: return Result.failure(IllegalStateException("Publication state is missing"))
            val updatedAt = publicLong(profile["profileUpdatedAt"])
            Result.success(PublicProviderProfileDraft(
                displayName, category, tagline, bio, serviceAreaRaw.filterIsInstance<String>(), services,
                distanceConsent, mapConsent, photoStoragePath, publishPhoto, published, updatedAt
            ))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable unavailable: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    /** Publish values that the worker explicitly selected; server validation remains authoritative. */
    suspend fun publishMyPublicProviderProfile(draft: PublicProviderProfileDraft): Boolean {
        val callable = "publishMyPublicProviderProfile"
        return try {
            val services = draft.services.map { offer ->
                mapOf(
                    "serviceId" to offer.serviceId,
                    "priceMinor" to offer.priceMinor,
                    "priceUnit" to offer.priceUnit
                )
            }
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "displayName" to draft.displayName,
                        "category" to draft.category,
                        "tagline" to draft.tagline,
                        "bio" to draft.bio,
                        "serviceArea" to draft.serviceArea,
                        "services" to services,
                        "showApproximateDistance" to draft.showApproximateDistance,
                        "showApproximateMapLocation" to draft.showApproximateMapLocation,
                        "photoStoragePath" to draft.photoStoragePath.orEmpty(),
                        "publishPhoto" to draft.publishPhoto,
                        "published" to draft.published
                    )
                )
                .await()
            val data = result.data as? Map<*, *> ?: return false
            data["saved"] == true && data["published"] == draft.published && publicLong(data["profileUpdatedAt"]) != null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable unavailable: ${e.javaClass.simpleName}")
            false
        }
    }

    suspend fun createPublicProviderServiceRequest(
        providerUid: String,
        serviceId: String,
        message: String
    ): Result<String> {
        val callable = "createPublicProviderServiceRequest"
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable,
                    "providerUid" to providerUid,
                    "serviceId" to serviceId,
                    "message" to message
                ))
                .await()
            val data = result.data as? Map<*, *> ?: return Result.failure(IllegalStateException("The request response was malformed."))
            val requestId = data["requestId"] as? String ?: return Result.failure(IllegalStateException("The server did not confirm the request."))
            if (data["providerUid"] != providerUid || data["serviceId"] != serviceId || data["status"] != "OPEN") {
                return Result.failure(IllegalStateException("The server did not confirm the request."))
            }
            Result.success(requestId)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    suspend fun getMyPublicProviderServiceRequests(): Result<List<PublicProviderServiceRequest>> {
        val callable = "getMyPublicProviderServiceRequests"
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable))
                .await()
            val data = result.data as? Map<*, *> ?: return Result.failure(IllegalStateException("The requests response was malformed."))
            val rows = data["requests"] as? List<*> ?: return Result.failure(IllegalStateException("The requests response was malformed."))
            val parsed = rows.map { raw ->
                val row = raw as? Map<*, *> ?: return Result.failure(IllegalStateException("A service request was malformed."))
                val requestId = row["requestId"] as? String ?: return Result.failure(IllegalStateException("A request ID is missing."))
                val requesterUid = row["requesterUid"] as? String ?: return Result.failure(IllegalStateException("A requester ID is missing."))
                val providerUid = row["providerUid"] as? String ?: return Result.failure(IllegalStateException("A provider ID is missing."))
                val serviceId = row["serviceId"] as? String ?: return Result.failure(IllegalStateException("A service ID is missing."))
                val serviceName = row["serviceName"] as? String ?: return Result.failure(IllegalStateException("A service name is missing."))
                val message = row["message"] as? String ?: return Result.failure(IllegalStateException("A request message is missing."))
                val status = row["status"] as? String ?: return Result.failure(IllegalStateException("A request status is missing."))
                val createdAt = publicLong(row["createdAt"]) ?: return Result.failure(IllegalStateException("A request time is malformed."))
                val viewerRole = row["viewerRole"] as? String ?: return Result.failure(IllegalStateException("A request role is missing."))
                if (requestId.isBlank() || requesterUid.isBlank() || providerUid.isBlank() || serviceId.isBlank() ||
                    message.length > 2_000 || status !in setOf("OPEN", "ACKNOWLEDGED", "DECLINED", "WITHDRAWN") ||
                    viewerRole !in setOf("PROVIDER", "REQUESTER")) return Result.failure(IllegalStateException("A service request was invalid."))
                PublicProviderServiceRequest(requestId, requesterUid, providerUid, serviceId, serviceName, message, status, createdAt, viewerRole)
            }
            Result.success(parsed)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    suspend fun respondPublicProviderServiceRequest(requestId: String, status: String): Boolean {
        val callable = "respondPublicProviderServiceRequest"
        if (status !in setOf("ACKNOWLEDGED", "DECLINED")) return false
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "requestId" to requestId, "status" to status))
                .await()
            val data = result.data as? Map<*, *> ?: return false
            data["requestId"] == requestId && data["status"] == status
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            false
        }
    }

    suspend fun startPublicProviderContact(
        providerUid: String?,
        serviceRequestId: String?,
        message: String
    ): Result<String> {
        val callable = "startPublicProviderContact"
        return try {
            val fields = mutableListOf<Pair<String, Any?>>("message" to message)
            providerUid?.takeIf { it.isNotBlank() }?.let { fields += "providerUid" to it }
            serviceRequestId?.takeIf { it.isNotBlank() }?.let { fields += "serviceRequestId" to it }
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, *fields.toTypedArray()))
                .await()
            val data = result.data as? Map<*, *> ?: return Result.failure(IllegalStateException("The contact response was malformed."))
            val threadId = data["threadId"] as? String ?: return Result.failure(IllegalStateException("The server did not confirm the message."))
            val recipientUid = data["recipientUid"] as? String ?: return Result.failure(IllegalStateException("The server did not confirm the recipient."))
            if (threadId.isBlank() || recipientUid.isBlank()) return Result.failure(IllegalStateException("The server did not confirm the message."))
            Result.success(threadId)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    suspend fun sendPublicProviderContactMessage(threadId: String, message: String): Boolean {
        val callable = "sendPublicProviderContactMessage"
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "threadId" to threadId, "message" to message))
                .await()
            val data = result.data as? Map<*, *> ?: return false
            data["threadId"] == threadId && data["sent"] == true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            false
        }
    }

    suspend fun getMyPublicProviderContactThreads(): Result<List<PublicProviderContactThread>> {
        val callable = "getMyPublicProviderContactThreads"
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable))
                .await()
            val data = result.data as? Map<*, *> ?: return Result.failure(IllegalStateException("The conversations response was malformed."))
            val rows = data["threads"] as? List<*> ?: return Result.failure(IllegalStateException("The conversations response was malformed."))
            val parsed = rows.map { raw ->
                val row = raw as? Map<*, *> ?: return Result.failure(IllegalStateException("A conversation was malformed."))
                val threadId = row["threadId"] as? String ?: return Result.failure(IllegalStateException("A conversation ID is missing."))
                val requesterUid = row["requesterUid"] as? String ?: return Result.failure(IllegalStateException("A conversation requester is missing."))
                val providerUid = row["providerUid"] as? String ?: return Result.failure(IllegalStateException("A conversation provider is missing."))
                val providerName = row["providerDisplayName"] as? String ?: return Result.failure(IllegalStateException("A provider name is missing."))
                val preview = row["lastMessagePreview"] as? String ?: return Result.failure(IllegalStateException("A message preview is missing."))
                val lastMessageAt = publicLong(row["lastMessageAt"]) ?: 0L
                val viewerRole = row["viewerRole"] as? String ?: return Result.failure(IllegalStateException("A conversation role is missing."))
                if (threadId.isBlank() || requesterUid.isBlank() || providerUid.isBlank() || preview.length > 160 ||
                    viewerRole !in setOf("PROVIDER", "REQUESTER")) return Result.failure(IllegalStateException("A conversation was invalid."))
                PublicProviderContactThread(threadId, requesterUid, providerUid, providerName, preview, lastMessageAt, viewerRole)
            }
            Result.success(parsed)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    fun streamPublicProviderContactMessages(threadId: String): Flow<List<PublicProviderContactMessage>> = callbackFlow {
        val store = firestore
        val uid = auth?.currentUser?.uid
        if (store == null || uid.isNullOrBlank() || threadId.isBlank() || '/' in threadId) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }
        val registration = store.collection("provider_contact_threads").document(threadId)
            .collection("messages")
            .orderBy("createdAt", Query.Direction.ASCENDING)
            .limitToLast(200)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) {
                    Log.w("FirebaseService", "Contact message stream unavailable: ${error?.javaClass?.simpleName ?: "unknown"}")
                    trySend(emptyList())
                    return@addSnapshotListener
                }
                val messages = snapshot.documents.mapNotNull { document ->
                    val authorUid = document.getString("authorUid") ?: return@mapNotNull null
                    val body = document.getString("body") ?: return@mapNotNull null
                    val createdAt = publicLong(document.get("createdAt")) ?: return@mapNotNull null
                    if (body.isBlank() || body.length > 1_500) return@mapNotNull null
                    PublicProviderContactMessage(document.id, authorUid, body, createdAt)
                }
                trySend(messages)
            }
        awaitClose { registration.remove() }
    }

    /**
     * Requirement 49: one announcement as this device should render it.
     *
     * `mustAcknowledge` and `acknowledged` are the server's, not computed here: whether an announcement may
     * be dismissed is a rule about the announcement's priority, and a second copy of it on the phone would
     * eventually disagree with the server that also enforces it on the read receipt.
     */
    data class AnnouncementItem(
        val announcementId: String,
        val title: String,
        val body: String,
        val priority: String,
        val acknowledged: Boolean,
        val mustAcknowledge: Boolean,
        val endsAt: Long,
        val publishedAt: Long
    )

    /** Requirement 49: what is showing for this account right now. Never empty means never hidden. */
    suspend fun getAnnouncements(): Result<List<AnnouncementItem>> {
        val callable = "getAnnouncements"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable).call(CallableContracts.payload(callable)).await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("announcements") as? List<*>).orEmpty().mapNotNull { raw ->
                val row = raw as? Map<*, *> ?: return@mapNotNull null
                AnnouncementItem(
                    announcementId = row["announcementId"] as? String ?: return@mapNotNull null,
                    title = row["title"] as? String ?: "",
                    body = row["body"] as? String ?: "",
                    priority = row["priority"] as? String ?: "ROUTINE",
                    acknowledged = row["acknowledged"] as? Boolean ?: false,
                    mustAcknowledge = row["mustAcknowledge"] as? Boolean ?: false,
                    endsAt = (row["endsAt"] as? Number)?.toLong() ?: 0L,
                    publishedAt = (row["publishedAt"] as? Number)?.toLong() ?: 0L
                )
            }
            Result.success(rows)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Quiet on purpose: announcements are ambient. A person opening the app to book a plumber must
            // not be shown an error because a notice could not be fetched.
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.success(emptyList())
        }
    }

    /** One announcement in the operator's history list. */
    data class AnnouncementHistoryRow(
        val announcementId: String,
        val title: String,
        val priority: String,
        val audience: String,
        val state: String,
        val endsAt: Long,
        val withdrawnReason: String
    )

    /**
     * Requirement 49: publish an announcement.
     *
     * The body is validated server-side; the result says whether a push actually went out, because
     * "recorded" and "notified" are different facts and an operator needs to know which they got.
     */
    suspend fun publishAnnouncement(
        title: String,
        body: String,
        priority: String,
        audience: String,
        startsAt: Long,
        endsAt: Long,
        district: String = ""
    ): Pair<Boolean, String> {
        val callable = "publishAnnouncement"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            // `district` is omitted rather than sent blank: the contract marks it optional, and the server
            // refuses a district on a non-district announcement. Sending "" would be a field the server has
            // to special-case; not sending it says the same thing unambiguously.
            val args: Array<Pair<String, Any?>> = if (district.isNotBlank()) {
                arrayOf(
                    "title" to title,
                    "body" to body,
                    "priority" to priority,
                    "audience" to audience,
                    "startsAt" to startsAt,
                    "endsAt" to endsAt,
                    "district" to district
                )
            } else {
                arrayOf(
                    "title" to title,
                    "body" to body,
                    "priority" to priority,
                    "audience" to audience,
                    "startsAt" to startsAt,
                    "endsAt" to endsAt
                )
            }
            val result = functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, *args))
                .await()
            val data = result.data as? Map<*, *>
            Pair(true, data?.get("note") as? String ?: "Published.")
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            // The server's message is the only useful one here: it lists the exact problems with the draft.
            Pair(false, CrashSafeReporting.message(e) ?: "The announcement was not published.")
        }
    }

    /** Requirement 49: withdraw one early. Not a delete -- the history keeps it with its reason. */
    suspend fun withdrawAnnouncement(announcementId: String, reason: String): Pair<Boolean, String> {
        val callable = "withdrawAnnouncement"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions
                .getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "announcementId" to announcementId,
                        "reason" to reason
                    )
                )
                .await()
            Pair(true, "Withdrawn.")
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Pair(false, CrashSafeReporting.message(e) ?: "It was not withdrawn.")
        }
    }

    /** Requirement 49: what has been announced, including what was taken back. */
    suspend fun listAnnouncementHistory(): Result<List<AnnouncementHistoryRow>> {
        val callable = "listAnnouncementHistory"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable).call(CallableContracts.payload(callable)).await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("items") as? List<*>).orEmpty().mapNotNull { raw ->
                val row = raw as? Map<*, *> ?: return@mapNotNull null
                AnnouncementHistoryRow(
                    announcementId = row["announcementId"] as? String ?: return@mapNotNull null,
                    title = row["title"] as? String ?: "",
                    priority = row["priority"] as? String ?: "",
                    audience = row["audience"] as? String ?: "",
                    state = row["state"] as? String ?: "",
                    endsAt = (row["endsAt"] as? Number)?.toLong() ?: 0L,
                    withdrawnReason = row["withdrawalReason"] as? String ?: ""
                )
            }
            Result.success(rows)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("Only a publisher can read the announcement history."))
        }
    }

    /** Requirement 49: record that this person has seen one. Returns whether the server accepted it. */
    suspend fun acknowledgeAnnouncement(announcementId: String): Boolean {
        val callable = "acknowledgeAnnouncement"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "announcementId" to announcementId))
                .await()
            true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            false
        }
    }

    /** One row of the operator's personal-data access queue, as the server projected it. */
    data class AccessQueueRow(
        val requestId: String,
        val uid: String,
        val reason: String,
        val status: String,
        val statusLabel: String,
        val requestedAt: Long,
        val dueAt: Long,
        val msRemaining: Long,
        val overdue: Boolean,
        /** The server already decided this operator may not verify it; the row states why. */
        val actionable: Boolean,
        val blockedReason: String
    )

    /**
     * Requirement 50: the operator's queue of personal-data access requests.
     *
     * Same rule as the appeal queue below: `actionable` and `blockedReason` are the SERVER's answers and
     * are rendered as given. The self-verification refusal is a rule about who may act, and a second copy
     * of it on the phone is a second thing to get wrong.
     */
    suspend fun getDataAccessQueue(): Result<List<AccessQueueRow>> {
        val callable = "getDataAccessQueue"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable).call(CallableContracts.payload(callable)).await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("rows") as? List<*>).orEmpty().mapNotNull { raw ->
                val row = raw as? Map<*, *> ?: return@mapNotNull null
                AccessQueueRow(
                    requestId = row["requestId"] as? String ?: return@mapNotNull null,
                    uid = row["uid"] as? String ?: "",
                    reason = row["reason"] as? String ?: "",
                    status = row["status"] as? String ?: "",
                    statusLabel = row["statusLabel"] as? String ?: "",
                    requestedAt = (row["requestedAt"] as? Number)?.toLong() ?: 0L,
                    dueAt = (row["dueAt"] as? Number)?.toLong() ?: 0L,
                    msRemaining = (row["msRemaining"] as? Number)?.toLong() ?: 0L,
                    overdue = row["overdue"] as? Boolean ?: false,
                    actionable = row["actionable"] as? Boolean ?: false,
                    blockedReason = row["blockedReason"] as? String ?: ""
                )
            }
            Result.success(rows)
        } catch (e: FirebaseFunctionsException) {
            Result.failure(
                IllegalStateException(
                    e.message ?: "Only an account that handles privacy requests can open this queue."
                )
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so the list is not loaded."))
        }
    }

    /**
     * Requirement 48: the operator's appeal queue.
     *
     * The `actionable` flag and its sentence come FROM THE SERVER and are rendered as given. Recomputing
     * them here would duplicate the conflict-of-interest rule on the client, and the two would eventually
     * disagree -- which is how a screen ends up offering a decision the server refuses.
     */
    suspend fun getSafetyAppealQueue(): Result<List<AppealQueueRow>> {
        val callable = "getSafetyAppealQueue"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable).call(CallableContracts.payload(callable)).await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("rows") as? List<*>).orEmpty().mapNotNull { raw ->
                val row = raw as? Map<*, *> ?: return@mapNotNull null
                AppealQueueRow(
                    appealRef = row["appealRef"] as? String ?: return@mapNotNull null,
                    enforcementRef = row["enforcementRef"] as? String ?: "",
                    submittedAt = (row["submittedAt"] as? Number)?.toLong() ?: 0L,
                    deadline = (row["deadline"] as? Number)?.toLong() ?: 0L,
                    msRemaining = (row["msRemaining"] as? Number)?.toLong() ?: 0L,
                    expired = row["expired"] as? Boolean ?: false,
                    actionable = row["actionable"] as? Boolean ?: false,
                    blockedReason = row["blockedReason"] as? String ?: ""
                )
            }
            Result.success(rows)
        } catch (e: FirebaseFunctionsException) {
            Result.failure(IllegalStateException(e.message ?: "Could not load appeals."))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so the list is not loaded."))
        }
    }

    /**
     * Scenario 8: the support contact block, from the SERVER.
     *
     * THE POINT OF THIS METHOD IS WHERE THE NUMBER COMES FROM. A number compiled into the APK cannot be
     * corrected after it leaks, and a build from a year ago keeps showing a line support has stopped using --
     * which is precisely the asset an impersonator needs. Reading it here means one place to fix it, and the
     * "we never ask" sentence arrives WITH the number so no screen can show one without the other.
     *
     * Returns null on failure rather than inventing anything. The sheet renders an explicit "you cannot check
     * numbers right now" state, because a wrong number is worse than no number.
     */
    suspend fun getSupportContact(): Result<Map<String, Any>?> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("getSupportContact")
            .call(CallableContracts.payload("getSupportContact"))
            .await()
        @Suppress("UNCHECKED_CAST")
        Result.success(result.data as? Map<String, Any>)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.w("FirebaseService", "getSupportContact failed: ${e.javaClass.simpleName}")
        Result.success(null)
    }

    /**
     * Scenario 8: "is this number really you?", answered by the server.
     *
     * The client sends ONLY the number the person typed. It does not send the configured number and it does
     * not compare anything locally, because a client-side comparison is one a patched or older build can get
     * wrong on the side that matters -- and "not us" printed next to our real number is the answer an
     * attacker wants the tool to give.
     */
    suspend fun checkSupportNumber(claimedNumber: String): Result<Pair<String, String>> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("checkSupportNumber")
            .call(CallableContracts.payload("checkSupportNumber", "claimedNumber" to claimedNumber))
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        val verdict = data["verdict"] as? String ?: "CANNOT_TELL"
        val message = data["message"] as? String ?: "We could not check that number."
        Result.success(verdict to message)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.w("FirebaseService", "checkSupportNumber failed: ${e.javaClass.simpleName}")
        // NOT a failure message: a broken check must not read as "not us", because that would tell a person
        // the real support line is an impostor. `CANNOT_TELL` is the only honest answer when the check fails.
        Result.success("CANNOT_TELL" to "We could not check that number. Do not share a PIN or a code with anyone.")
    }

    /**
     * Scenario 8: report that somebody impersonated support.
     *
     * Returns the severity so the sheet can say something true about what happens next: a loss goes to the
     * fraud queue immediately, and the message must not imply the payment can be reversed, because the
     * platform cannot reverse a transfer made outside it.
     */
    suspend fun reportSupportImpersonation(
        lostMoney: Boolean,
        sharedPin: Boolean,
        sharedCode: Boolean,
        attackerContact: String,
        note: String
    ): Triple<String?, String, String?> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("reportSupportImpersonation")
            .call(
                CallableContracts.payload(
                    "reportSupportImpersonation",
                    "lostMoney" to lostMoney,
                    "sharedPin" to sharedPin,
                    "sharedCode" to sharedCode,
                    "attackerContact" to attackerContact.ifBlank { null },
                    "note" to note.ifBlank { null }
                )
            )
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        Triple(
            data["reportId"] as? String,
            data["message"] as? String ?: "Thank you for telling us.",
            data["neverAsks"] as? String
        )
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.w("FirebaseService", "reportSupportImpersonation failed: ${e.javaClass.simpleName}")
        Triple(null, CrashSafeReporting.message(e) ?: "The report could not be filed.", null)
    }

    /**
     * Scenario 8: the operator's impersonation queue. FRAUD_LOSS rows come first, sorted by the server.
     */
    suspend fun getImpersonationQueue(status: String = "OPEN"): Result<List<Map<String, Any>>> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("getImpersonationQueue")
            .call(CallableContracts.payload("getImpersonationQueue", "status" to status))
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        @Suppress("UNCHECKED_CAST")
        val rows = (data["rows"] as? List<*>)?.mapNotNull { it as? Map<String, Any> } ?: emptyList()
        Result.success(rows)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.w("FirebaseService", "getImpersonationQueue failed: ${e.javaClass.simpleName}")
        Result.failure(IllegalStateException(e.message ?: "Could not load the queue."))
    }

    /**
     * Scenario 3: reload a report the person raised, so reopening the sheet shows its real state.
     *
     * The sheet needs this because the alternative is a screen that always starts blank: a resident who
     * filed an hour ago and comes back would be offered "Pause the job" again, tap it, and be told the report
     * already exists. Fetching the state is what makes the third visit behave like the first did.
     *
     * Returns null when the server says the report is not there. That is also the answer a STRANGER gets, by
     * design -- the server masks a probe as not-found rather than permission-denied, so a report id cannot
     * be tested for existence. The screen treats a null as "no report to show", which is exactly right.
     */
    suspend fun getIncapacityReport(reportId: String): Result<Map<String, Any>?> {
        val callable = "getIncapacityReport"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "reportId" to reportId))
                .await()
            @Suppress("UNCHECKED_CAST")
            Result.success(result.data as? Map<String, Any>)
        } catch (e: FirebaseFunctionsException) {
            // A not-found is the ordinary "there is nothing here" answer, not an error to show.
            if (e.code == FirebaseFunctionsException.Code.NOT_FOUND) {
                Result.success(null)
            } else {
                Result.failure(IllegalStateException(e.message ?: "Could not load the report."))
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so the report is not loaded."))
        }
    }

    /**
     * Scenario 3: the operator's incapacity desk.
     *
     * Rows carry NO medical note and NO uid -- `incidentQueueRow` is deliberately narrow, and the queue
     * response adds `noteRedacted`. The detail is fetched per report through [getIncapacityReport], which
     * records the read. So an operator scrolling this list is not reading anyone's account of an emergency,
     * and when they do open one, that act is in the ledger.
     */
    suspend fun getIncapacityQueue(status: String? = "OPEN"): Result<List<Map<String, Any>>> {
        val callable = "getIncapacityQueue"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "status" to status))
                .await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("rows") as? List<*>).orEmpty().mapNotNull { it as? Map<String, Any> }
            Result.success(rows)
        } catch (e: FirebaseFunctionsException) {
            Result.failure(IllegalStateException(e.message ?: "Could not load the incapacity desk."))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so the desk is not loaded."))
        }
    }

    /**
     * Requirement 48: decide a safety appeal. Always arrives through the admin desk, and the server refuses
     * the administrator who issued the original decision.
     */
    suspend fun decideSafetyAppeal(
        appealRef: String,
        outcome: String,
        rationale: String
    ): Result<String> {
        val callable = "decideSafetyAppeal"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "appealRef" to appealRef,
                        "outcome" to outcome,
                        "rationale" to rationale
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            val lifted = data?.get("restrictionLifted") as? Boolean ?: false
            Result.success(
                if (lifted) {
                    "Recorded. The restriction is lifted and the person can be told."
                } else {
                    "Recorded. The restriction stays in place and the person can be told why."
                }
            )
        } catch (e: FirebaseFunctionsException) {
            Result.failure(IllegalStateException(e.message ?: "The decision was not recorded."))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server. Nothing was changed."))
        }
    }

    /**
     * REVIEW-MOD: report a review that should not be public.
     *
     * Reporting hides nothing. A moderator who is not a party to the job decides it later, and the
     * policy refuses the review's own author — reporting your own review is a delete request in
     * disguise, which is why the server says so rather than accepting it.
     *
     * `reason` is a closed set the server validates: HARASSMENT_OR_THREAT, HATE_SPEECH,
     * PERSONAL_INFORMATION, SPAM_OR_ADVERTISING, NOT_A_REAL_JOB, UNFAIR_OR_UNTRUE, OFF_TOPIC. It is
     * passed as a string rather than an enum so an unknown value is refused by the server (which
     * names the accepted set) instead of being quietly mapped to a neighbouring reason on the device.
     * There is no free-text field: anything a person wants to explain belongs in an incident report.
     */
    suspend fun reportReview(
        reviewId: String,
        reason: String
    ): ReviewReportOutcome {
        val callable = "reportReview"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "reviewId" to reviewId,
                        "reason" to reason
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            ReviewReportOutcome.Filed(
                reportId = data?.get("reportId") as? String ?: "",
                message = data?.get("message") as? String
                    ?: "Your report is recorded. A moderator will review it."
            )
        } catch (e: FirebaseFunctionsException) {
            ReviewReportOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "We could not report that review."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            ReviewReportOutcome.Rejected("We could not reach the server, so nothing was reported.")
        }
    }

    /**
     * GAP-013: respond to a review about the caller, who must be its subject.
     *
     * One response per review, enforced in the server transaction: a second attempt is refused
     * by the server, so this wrapper neither retries nor local-caches a response -- a device copy
     * would show words the profile is not showing.
     */
    suspend fun respondToReview(
        reviewId: String,
        response: String
    ): ReviewResponseOutcome {
        val callable = "respondToReview"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "reviewId" to reviewId,
                        "response" to response
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            ReviewResponseOutcome.Responded(
                message = data?.get("message") as? String
                    ?: "Your response is recorded."
            )
        } catch (e: FirebaseFunctionsException) {
            ReviewResponseOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "Your response could not be recorded."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            ReviewResponseOutcome.Rejected("We could not reach the server, so nothing was recorded.")
        }
    }

    /**
     * REVIEW-MOD: decide a review report. Admin-only.
     *
     * `outcome` is `HIDE`, `RESTORE` or `DISMISS`. Hiding recomputes the worker's public aggregate on
     * the server, so the response's `visibility` is the only trustworthy statement of what a profile
     * now shows.
     */
    suspend fun decideReviewReport(
        reportId: String,
        outcome: String,
        rationale: String
    ): ReviewModerationOutcome {
        val callable = "decideReviewReport"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "reportId" to reportId,
                        "outcome" to outcome,
                        "rationale" to rationale
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            ReviewModerationOutcome.Decided(
                status = data?.get("status") as? String ?: "",
                visibility = data?.get("visibility") as? String ?: "",
                message = data?.get("message") as? String ?: "The report was decided."
            )
        } catch (e: FirebaseFunctionsException) {
            ReviewModerationOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() } ?: "The moderation could not be recorded."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            ReviewModerationOutcome.Rejected("We could not reach the server, so nothing changed.")
        }
    }

    /**
     * R10-P2-06: record a rating on the server.
     *
     * One per job per direction, only after completion, only between the two participants — all
     * decided server-side from the stored job. The device keeps no authority over the stars.
     */
    suspend fun submitRating(
        jobId: String,
        subjectUid: String,
        stars: Int,
        review: String,
        sharePublicly: Boolean = false
    ): RatingSubmissionOutcome {
        val callable = "submitRating"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "jobId" to jobId,
                        "subjectUid" to subjectUid,
                        "stars" to stars,
                        "review" to review,
                        "sharePublicly" to sharePublicly
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            RatingSubmissionOutcome.Recorded((data?.get("average") as? Number)?.toDouble() ?: 0.0)
        } catch (e: FirebaseFunctionsException) {
            RatingSubmissionOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() } ?: "That rating could not be recorded."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            RatingSubmissionOutcome.Rejected("We could not reach the server, so your rating was not recorded.")
        }
    }

    /**
     * R10-P2-03: ask the server what actually happened to an emergency alert.
     *
     * The sentence is composed server-side from the dispatch record, so the app cannot claim a
     * delivery that did not happen.
     */
    suspend fun fetchSosDispatchStatus(incidentId: String): SosDispatchInfo? {
        val callable = "getSosDispatchStatus"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "incidentId" to incidentId))
                .await()
            val data = result.data as? Map<*, *> ?: return null
            SosDispatchInfo(
                state = data["state"] as? String ?: "UNKNOWN",
                message = data["message"] as? String ?: "",
                chatMessage = data["chatMessage"] as? String ?: "",
                adviseDirectCall = data["adviseDirectCall"] == true
            )
        } catch (e: FirebaseFunctionsException) {
            if (e.code == FirebaseFunctionsException.Code.NOT_FOUND) return null
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * R06-P2-01 / R06-P2-02: ask the server to purge this account's Firestore records **and**
     * Cloud Storage objects, in that order, before anything irreversible happens.
     *
     * The purge moved server-side because the client cannot be the judge of whether data is gone:
     * it used to delete the Firebase Auth user unconditionally after a Firestore delete that may
     * have failed, and it never touched Storage at all (KYC documents, guarantor portraits,
     * avatars and job photos stayed behind). The server re-checks the five-minute fresh-auth
     * window, verifies that every `jobId` really belongs to the caller, and reports counts.
     *
     * The Firebase Auth user is deleted by [deleteCurrentUser] ONLY when this returns
     * [AccountDeletionOutcome.Purged]; every other outcome leaves the signed-in session alive so
     * the account can still be finished or retried.
     */
    suspend fun requestAccountDeletion(jobIds: List<String> = emptyList()): AccountDeletionOutcome {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("deleteMyAccount")
                // R05-P2-06: validated against the typed contract before the network call.
                .call(CallableContracts.payload("deleteMyAccount", "jobIds" to jobIds))
                .await()
            val data = result.data as? Map<*, *>
                ?: return AccountDeletionOutcome.Failed("The server returned no deletion report. Your account was kept.")
            if (data["complete"] == true) {
                AccountDeletionOutcome.Purged(
                    storageDeleted = (data["storageDeleted"] as? Number)?.toInt() ?: 0,
                    firestoreDocsDeleted = (data["firestoreDocsDeleted"] as? Number)?.toInt() ?: 0
                )
            } else {
                AccountDeletionOutcome.Incomplete(
                    message = "Some of your data could not be removed, so your account was kept.",
                    storagePending = (data["storagePending"] as? Number)?.toInt() ?: 1,
                    firestorePending = (data["firestorePending"] as? Number)?.toInt() ?: 1
                )
            }
        } catch (e: FirebaseFunctionsException) {
            val details = (e.details as? Map<*, *>)
                ?.entries
                ?.associate { (key, value) -> key.toString() to value }
                ?: emptyMap()
            AccountDeletionRules.outcomeOf(
                errorCode = e.code.name,
                message = e.message,
                details = details
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "deleteMyAccount failed: ${e.javaClass.simpleName}")
            AccountDeletionOutcome.Failed(
                "We could not reach the server, so nothing was deleted. Check your connection and try again."
            )
        }
    }

    /**
     * R06-P2-04: remove this device's push token from the account before the session ends.
     *
     * A token left registered server-side keeps delivering another person's notifications to a
     * phone that has signed out — or, after a deletion, to an account that no longer exists.
     */
    suspend fun clearMyPushTokens(token: String? = null): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("clearMyPushTokens")
                .call(CallableContracts.payload("clearMyPushTokens", "token" to token))
                .await()
            true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "clearMyPushTokens failed: ${e.javaClass.simpleName}")
            false
        }
    }

    /**
     * R06-P2-05: refresh the Firebase `auth_time` claim with a fresh Google credential.
     *
     * The five-minute window on account deletion used to have no in-app path to satisfy it: the
     * user was told to sign out and back in, which loses the context of what they were doing (and,
     * for a phone account, is not always possible). Re-authenticating keeps the same `uid` and
     * refreshes the claim the server checks.
     */
    suspend fun reauthenticateWithGoogle(idToken: String): Result<Unit> {
        val user = auth?.currentUser
            ?: return Result.failure(Exception("Sign in again to continue."))
        return try {
            val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
            user.reauthenticate(credential).await()
            Result.success(Unit)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Google re-authentication failed: ${e.javaClass.simpleName}")
            Result.failure(Exception(reauthFailureMessage(e)))
        }
    }

    /** Reauthenticate the SAME account using a server-bound UgaText challenge. */
    suspend fun reauthenticateWithPhoneCode(otpCode: String): Result<Unit> {
        val expectedUid = pendingReauthUid
            ?: return Result.failure(Exception("Request a new code first."))
        if (auth?.currentUser?.uid != expectedUid) {
            clearPendingPhoneVerification()
            return Result.failure(Exception("Your account changed. Sign in again to continue."))
        }
        return exchangeUgaTextCode(otpCode, "reauth", expectedUid).map { Unit }
    }

    /**
     * R06-P2-03: attach a Google identity to the account that is already signed in.
     *
     * Previously a Google sign-in always called `signInWithCredential`, so a person who already had
     * a phone account and then tapped "Continue with Google" either landed in a second account (a
     * second wallet, a second set of jobs) or was dropped at a generic error. Linking keeps one
     * uid and one wallet. A provider conflict is reported as [IdentityLinkResult.Collision] so the
     * UI can explain it instead of guessing.
     */
    suspend fun linkGoogleAccount(idToken: String): IdentityLinkResult {
        val user = auth?.currentUser ?: return IdentityLinkResult.NotSignedIn
        return try {
            val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
            user.linkWithCredential(credential).await()
            IdentityLinkResult.Linked
        } catch (e: FirebaseAuthUserCollisionException) {
            Log.d("FirebaseService", "Google link collision: credential already in use")
            IdentityLinkResult.Collision(e.message)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Google link failed: ${e.javaClass.simpleName}")
            IdentityLinkResult.Failed(identityLinkFailureMessage(e))
        }
    }

    // ==================== AUTH-001: Phone Authentication ====================
    // Google Sign-In authentication
    suspend fun signInWithGoogle(idToken: String): Result<FirebaseUser> {
        return try {
            val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
            val authResult = auth?.signInWithCredential(credential)?.await()
            val user = authResult?.user
            if (user != null) {
                _currentUserState.value = user
                Result.success(user)
            } else {
                Result.failure(Exception("Google sign-in returned null user"))
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Google sign-in error: ${CrashSafeReporting.message(e)}")
            Result.failure(e)
        }
    }
    
    // ==================== AUTH-001: Phone Authentication ====================


    /** UgaText is the only SMS transport. Signed-in requests are bound reauthentication. */
    suspend fun sendPhoneVerificationCode(phoneNumber: String): Result<String> {
        val phone = toE164PhoneNumber(phoneNumber)
            ?: return Result.failure(Exception("Enter a valid Ugandan phone number."))
        clearPendingPhoneVerification()
        val expectedUid = auth?.currentUser?.uid
        val purpose = if (expectedUid == null) "sign_in" else "reauth"
        return try {
            val result = FirebaseFunctions.getInstance().getHttpsCallable("sendOtp")
                .call(CallableContracts.payload("sendOtp", "phoneNumber" to phone, "purpose" to purpose)).await()
            val id = (result.data as? Map<*, *>)?.get("requestId") as? String
                ?: return Result.failure(Exception("Verification returned no session. Please try again."))
            if (auth?.currentUser?.uid != expectedUid) {
                return Result.failure(Exception("Your account changed. Request a new code."))
            }
            pendingPhoneVerificationId = id
            pendingVerificationPhoneNumber = phone
            pendingReauthUid = expectedUid
            Result.success(id)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            clearPendingPhoneVerification()
            Result.failure(Exception(phoneAuthFailureMessage(error)))
        }
    }

    suspend fun verifyPhoneCode(otpCode: String): Result<FirebaseUser?> =
        exchangeUgaTextCode(otpCode, "sign_in", null)

    /** No local code acceptance, no anonymous fallback and no account switch during reauthentication. */
    private suspend fun exchangeUgaTextCode(
        otpCode: String, purpose: String, expectedUid: String?
    ): Result<FirebaseUser?> {
        val phone = pendingVerificationPhoneNumber
            ?: return Result.failure(Exception("Request a verification code first."))
        if (pendingPhoneVerificationId.isNullOrBlank() || !Regex("^[0-9]{4,8}$").matches(otpCode.trim())) {
            return Result.failure(Exception("Enter the code from the SMS."))
        }
        val authInstance = auth ?: return Result.failure(Exception("Sign in again to continue."))
        return try {
            val result = FirebaseFunctions.getInstance().getHttpsCallable("verifyOtp")
                .call(CallableContracts.payload("verifyOtp", "phoneNumber" to phone,
                    "code" to otpCode.trim(), "purpose" to purpose)).await()
            val data = result.data as? Map<*, *> ?: return Result.failure(Exception("Verification unavailable."))
            val uid = data["uid"] as? String ?: return Result.failure(Exception("Verification returned no account."))
            val token = data["token"] as? String ?: return Result.failure(Exception("Verification returned no session."))
            if (expectedUid != null && (uid != expectedUid || authInstance.currentUser?.uid != expectedUid)) {
                return Result.failure(Exception("Your account changed. Sign in again to continue."))
            }
            val user = authInstance.signInWithCustomToken(token).await().user
            if (user == null || user.isAnonymous || user.uid != uid) {
                Result.failure(Exception("Phone verification did not complete. Request a new code."))
            } else {
                user.getIdToken(true).await()
                clearPendingPhoneVerification()
                _currentUserState.value = user
                Result.success(user)
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Result.failure(Exception(phoneAuthFailureMessage(error)))
        }
    }

    // --- Firestore Data Operations ---

    /**
     * Mirrors a job into Firestore.
     *
     * AUDIT-R20: returns whether the server ACCEPTED the write. It used to return `Unit` and swallow
     * every failure at debug level, so a rules denial (a transition the server does not permit, or a
     * stale row) left the local job in a state the server had refused with nothing to reconcile them.
     * The SOS path already had this shape -- record the outcome, queue a retry -- and jobs did not.
     *
     * Returning `false` is NOT an error the caller must abort on: the Room row stays the source of
     * truth for the UI, exactly as before. It exists so a caller can surface or retry the divergence
     * instead of losing it.
     *
     * NOTE: do not name the sibling mirrors in KDoc here. `JobSyncPolicyTest` slices the source
     * between `syncJobToFirestore` and the next mirror's declaration, and a doc link would match
     * that marker first, inverting the slice.
     */
    suspend fun syncJobToFirestore(job: JobPostEntity): Boolean {
        val db = firestore ?: return false
        val actorUid = auth?.currentUser?.uid ?: return false
        if (actorUid.isBlank() || (actorUid != job.postedByUid && actorUid != job.assignedProviderUid)) return false
        if (!job.hasRepresentableMoneyFields) return false
        // Firestore/Cloud Functions v1 still expects major-unit Numbers. Cross that compatibility
        // boundary only when the numeric round trip reproduces the exact stored minor units.
        val budgetMajor = job.budgetMinor?.let(Money::toMajorUnitsExact) ?: return false
        val grandTotalMajor = job.grandTotalMinor?.let(Money::toMajorUnitsExact) ?: return false
        try {
            // D-2026-11-24-2 / A4: omit both coordinate keys unless this job has one valid pair.
            // Firestore accepts an absent pair, but explicit nulls and half-pairs fail its create rule;
            // absent coordinates keep the dispatcher's NO_LOCATION outcome intact.
            val jobLocationFields = JobSyncPolicy.jobLocationFields(job.latitude, job.longitude)
            val jobData = mapOf(
                "id" to job.id,
                "title" to job.title,
                "category" to job.category,
                "description" to job.description,
                // C2-2 Fix #4 (F4): the authoritative owner uid travels with the document so the
                // server side (releaseEscrowToWorker) can authorize on it. The client-supplied value
                // is NOT trusted on its own — firestore.rules binds it to request.auth.uid on
                // create, and the Cloud Function only ever READS it.
                "postedByUid" to (job.postedByUid ?: ""),
                // DISPLAY-ONLY text; never an authorization key.
                "postedByResident" to job.postedByResident,
                "district" to job.district,
                "streetAddress" to job.streetAddress,
                "apartmentSuite" to job.apartmentSuite,
                "landmarkDirections" to job.landmarkDirections,
                "scheduledAt" to job.scheduledAt,
                "photos" to job.photos,
                // SEC-008: the ground-proof URLs, which `firestore.rules` now lets a participant
                // write on a job that is underway. They were never mirrored, so the release path
                // judged a proof field the server could not see.
                "beforePhotoUrl" to (job.beforePhotoUrl ?: ""),
                "afterPhotoUrl" to (job.afterPhotoUrl ?: ""),
                "budget" to budgetMajor,
                "urgency" to job.urgency,
                // N4: firestore.rules authorises job updates against the REQUESTED / QUOTED /
                // ACCEPTED_FUNDED vocabulary, so the local value is translated here instead of
                // syncing a display label ("Requested") that the rules cannot match.
                "status" to JobStatusVocabulary.firestoreValue(job.status),
                "assignedProviderId" to (job.assignedProviderId ?: ""),
                // AUDIT-R17/R18: `assignedProviderUid` is the CANONICAL worker identity and the field
                // `firestore.rules` (`isJobParticipant`) and `decideEscrowRelease` authorise against --
                // but it was never mirrored, so the server could only ever match the catalogue id
                // stored in `assignedProviderId`. A catalogue id (`prov_1`) is seed data with no
                // `users/{id}` document behind it, so the payee lookup found nothing and the release
                // would fail for every real worker. Sending the uid lets the server resolve the payee.
                "assignedProviderUid" to (job.assignedProviderUid ?: ""),
                "assignedProviderName" to (job.assignedProviderName ?: ""),
                "createdTimestamp" to job.createdTimestamp,
                "grandTotal" to grandTotalMajor,
                "escrowStatus" to job.escrowStatus,
                "paymentChannel" to job.paymentChannel,
                "momoPhoneNumber" to job.momoPhoneNumber,
                "jobType" to job.jobType,
                "recurringSchedule" to job.recurringSchedule,
                "recurringStartDate" to job.recurringStartDate,
                // D-2026-11-24-3: matching authorization is server-owned. It is intentionally not
                // part of this client mirror; the owner opt-in goes through a server callable.
            ) + jobLocationFields
            // R07-P2-03: withhold the fields the server owns (terminal escrow outcomes, priced
            // amounts after funding). A merge keeps the server's values instead of deleting them —
            // a plain `set()` would wipe the escrow state the Functions wrote.
            val writable = JobSyncPolicy.clientPayload(jobData, job.status, job.escrowStatus)
            db.collection("jobs")
                .document(job.id)
                .set(writable, com.google.firebase.firestore.SetOptions.merge())
                .await()
            Log.d("FirebaseService", "Successfully synced job ${job.id} to Firestore")
            return true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Deliberately not silent: a DENIED write means the server state and the local row have
            // diverged, which is the one thing an offline-first sync must not hide.
            Log.w("FirebaseService", "Firestore sync job REJECTED ${job.id}: ${CrashSafeReporting.message(e)}")
            return false
        }
    }

    /**
     * Applies one job-status edge with a Firestore document transaction instead of replaying a full
     * stale job snapshot. The exact source state is a compare-and-set precondition; a competing
     * server update becomes `Conflict`, never an out-of-order overwrite. A retry that observes the
     * requested target is idempotently acknowledged after rechecking actor and job bindings.
     */
    suspend fun applyJobStatusTransition(
        job: JobPostEntity,
        expectedLocalStatus: String,
        targetLocalStatus: String,
        actorUid: String
    ): JobStatusWriteResult {
        val db = firestore ?: return JobStatusWriteResult.RetryableFailure
        val authUid = auth?.currentUser?.uid
        if (authUid.isNullOrBlank() || authUid != actorUid || job.id.isBlank() || '/' in job.id) {
            return JobStatusWriteResult.Unauthorized
        }
        val expected = JobStatusVocabulary.firestoreValue(expectedLocalStatus)
        val target = JobStatusVocabulary.firestoreValue(targetLocalStatus)
        if (expected.isBlank() || target.isBlank()) return JobStatusWriteResult.Conflict
        val ref = db.collection("jobs").document(job.id)
        return try {
            db.runTransaction { transaction ->
                if (auth?.currentUser?.uid != actorUid) return@runTransaction JobStatusWriteResult.Unauthorized
                val snapshot = transaction.get(ref)
                if (!snapshot.exists()) return@runTransaction JobStatusWriteResult.Conflict
                val ownerUid = snapshot.getString("postedByUid").orEmpty()
                val assignedUid = snapshot.getString("assignedProviderUid").orEmpty()
                if (ownerUid != job.postedByUid.orEmpty() ||
                    assignedUid != job.assignedProviderUid.orEmpty() ||
                    (actorUid != ownerUid && actorUid != assignedUid)
                ) return@runTransaction JobStatusWriteResult.Unauthorized

                val current = snapshot.getString("status").orEmpty()
                when {
                    current == target -> JobStatusWriteResult.AlreadyApplied
                    current != expected -> JobStatusWriteResult.Conflict
                    expected == target -> JobStatusWriteResult.AlreadyApplied
                    else -> {
                        transaction.update(ref, "status", target)
                        JobStatusWriteResult.Applied
                    }
                }
            }.await()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "Job status transaction unconfirmed: ${e.javaClass.simpleName}")
            JobStatusWriteResult.RetryableFailure
        }
    }

    /** AUDIT-R20: returns whether the server accepted the mirror; see [syncJobToFirestore]. */
    suspend fun syncProviderToFirestore(provider: ServiceProviderEntity): Boolean {
        val ownerUid = auth?.currentUser?.uid ?: return false
        if (provider.id != ownerUid) return false
        val hourlyRateMajor = provider.hourlyRateMinor?.let(Money::toMajorUnitsExact) ?: return false
        val db = firestore ?: return false
        try {
            val providerData = mapOf(
                "id" to provider.id,
                "name" to provider.name,
                "tagline" to provider.tagline,
                "category" to provider.category,
                "neighborhood" to provider.neighborhood,
                "hourlyRate" to hourlyRateMajor,
                // AUDIT-R39: `rating` and `completedJobsCount` are deliberately NOT mirrored. The
                // worker's own device was the only writer of both, so a modified client could set
                // its own reputation, and every screen that shows a provider reads this field.
                // firestore.rules now refuses them from a client; withholding them here means the
                // merged write stays accepted instead of being rejected wholesale. Reputation is
                // maintained server-side (`worker_stats` from `submitRating`).
                // FULL-039: residence verification is a server decision, never a local badge.
                "bio" to provider.bio,
                "skillsCsv" to provider.skillsCsv
            )
            // MERGE, not replace. A full `set` deletes every field this map omits -- including
            // `isActivated`, `kycStatus` and `dispatchTopic`, which are server-owned. A worker
            // simply re-syncing their own profile would therefore have silently un-suspended
            // themselves and erased their own KYC decision, whatever the rules said. It also means
            // the owner-write allowlist in `firestore.rules` sees only these catalogue fields as
            // affected, which is exactly the set it permits.
            db.collection("providers")
                .document(ownerUid)
                .set(providerData, com.google.firebase.firestore.SetOptions.merge())
                .await()
            return true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // AUDIT-R20: not silent -- a denied provider write diverges the account's presence.
            Log.w("FirebaseService", "Firestore sync provider REJECTED ${provider.id}: ${CrashSafeReporting.message(e)}")
            return false
        }
    }

    /** FULL-040: legacy full-document mirrors cannot create or mutate authoritative disputes. */
    @Deprecated("Use fileDispute; old mirrors require reconciliation, not replay")
    suspend fun syncDisputeToFirestore(dispute: DisputeEntity): Boolean {
        return false
    }

    /**
     * REM-082: load the sensitive SOS desk queue from the server and preserve read failures as failures.
     *
     * A valid empty queue is `{success: true, incidents: []}`. A failed call, malformed response, or
     * missing purpose is never converted to an empty list, because that would tell the operator no one
     * needs help when the app actually could not verify the server queue. The desk purpose is passed
     * to the server's sensitive-read ledger and the response is strictly decoded before use.
     */
    suspend fun getSosQueue(purposeRef: String): SosQueueCallResult = try {
        val normalizedPurpose = purposeRef.trim()
        require(normalizedPurpose.isNotEmpty()) { "A purpose reference is required to read the SOS queue." }
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getSosQueue")
            .call(CallableContracts.payload("getSosQueue", "purposeRef" to normalizedPurpose))
            .await()
        SosQueueCallResult.Success(SosIncidentQueue.fromCallablePayload(result.data))
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        Log.e("FirebaseService", "getSosQueue failed: ${CrashSafeReporting.message(e)}")
        SosQueueCallResult.Unavailable
    }

    /**
     * AUDIT-A-SOS / REM-038: move an incident through the ADMIN DESK's server callable.
     *
     * This closes the gap the desk was built on top of. `acknowledgeSos` and `resolveSosIncident`
     * existed on the server, wrote an append-only `admin_audit` line and the incident's lifecycle
     * state, and checked the caller's admin claim there -- and the app called NEITHER. The desk wrote
     * its own Room row instead and reported success, so: the operator's acknowledgement never reached
     * the server, the incident stayed ACTIVE in `getSosQueue` and `getSafetyMetrics` forever, and no
     * audit line was ever written for the single most safety-critical action in the product.
     *
     * Returns the server's own sentence on a refusal (an `HttpsError` carries the useful one: "Another
     * administrator has already acknowledged this incident", "Only an open incident can be resolved").
     * A locally constructed message would tell the operator their tap failed without telling them why,
     * and "why" is what decides whether they retry.
     */
    suspend fun acknowledgeSosIncident(sosIncidentId: String): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions.getHttpsCallable("acknowledgeSos")
            .call(CallableContracts.payload("acknowledgeSos", "sosIncidentId" to sosIncidentId))
            .await()
        readSosDeskOutcome(result.data, "The incident could not be acknowledged.")
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        sosDeskFailure("acknowledgeSos", e, "The incident could not be acknowledged.")
    }

    suspend fun resolveSosIncident(sosIncidentId: String): Pair<Boolean, String> = try {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions.getHttpsCallable("resolveSosIncident")
            .call(CallableContracts.payload("resolveSosIncident", "sosIncidentId" to sosIncidentId))
            .await()
        readSosDeskOutcome(result.data, "The incident could not be resolved.")
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        sosDeskFailure("resolveSosIncident", e, "The incident could not be resolved.")
    }

    /**
     * The server returns `{success: true, sosIncidentId}`. A 200 that does not say so is NOT a
     * transitioned incident -- fail closed, exactly as the escrow path does.
     */
    @Suppress("UNCHECKED_CAST")
    private fun readSosDeskOutcome(data: Any?, fallbackMessage: String): Pair<Boolean, String> {
        val body = data as? Map<String, Any> ?: emptyMap()
        return if (body["success"] as? Boolean == true) Pair(true, "") else Pair(false, fallbackMessage)
    }

    /**
     * A handled failure on an emergency path: nothing moved, the operator is told, and the event is
     * recorded. An `HttpsError` carries the server's own refusal sentence -- "Another administrator has
     * already acknowledged this incident" is the sentence that tells the operator not to retry.
     */
    private fun sosDeskFailure(name: String, e: Exception, fallbackMessage: String): Pair<Boolean, String> {
        Log.e("FirebaseService", "$name failed: ${CrashSafeReporting.message(e)}")
        CrashReporting.recordNonFatal(e)
        return Pair(false, e.message?.takeIf { it.isNotBlank() } ?: fallbackMessage)
    }

    /**
     * AUDIT-A-SOS: mirrors a locally-filed SOS incident into the Firestore `sosIncidents`
     * collection that the admin-gated `getSosQueue` callable reads. Room remains the source of
     * truth; this write is best-effort and never rolls back the local incident.
     */
    /**
     * R04-P2-05: returns whether the mirror actually landed. It used to return Unit and swallow the
     * failure, so "mirrored" could not be recorded and nothing could retry it.
     */
    suspend fun syncSosIncidentToFirestore(incident: SosIncidentEntity, raiserUid: String? = null): Boolean {
        val sessionUid = auth?.currentUser?.uid ?: return false
        if (raiserUid != null && (raiserUid.isBlank() || raiserUid != sessionUid)) return false
        // Local ACK/CLEAR is not authority to mutate the server. Those actions have their own
        // role-gated callables; a reconciliation pass must never replay a lifecycle overwrite.
        return try {
            val request = CallableContracts.payload("raiseSosIncident",
                "sessionUid" to sessionUid, "incidentId" to incident.id, "jobId" to incident.jobId,
                "latitude" to incident.latitude, "longitude" to incident.longitude,
                "originMode" to if (raiserUid != null) "authenticated_raise" else "legacy_mirror",
                "expectedStatus" to incident.status)
            if (auth?.currentUser?.uid != sessionUid) return false
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("raiseSosIncident")
                .call(request)
                .await()
                .data as? Map<*, *>
            // A callable result acknowledges an existing immutable intake too. Never replace its
            // server dispatch, lifecycle, first raiser or provider evidence with the local row.
            auth?.currentUser?.uid == sessionUid && result?.get("recorded") == true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "SOS intake unconfirmed: ${e.javaClass.simpleName}")
            return false
        }
    }

    /**
     * Upload one identity photo to the prefix the submission callable accepts.
     *
     * `users/{uid}/guarantors/` and not `users/{uid}/kyc/`, even though the latter is what
     * [uploadKycDocument] writes: the submission callable validates that private path prefix,
     * so a path from the older uploader is refused. The
     * storage rule for that prefix additionally bounds size (<8 MB) and requires an image content
     * type, so both ends agree about what may be written there.
     *
     * Returns the Storage PATH, never a download URL: the review callable fetches the bytes itself
     * through an admin-only path, and a URL in the document would outlive the review.
     */
    suspend fun uploadKycVerificationPhoto(photoUri: Uri): String? {
        val uid = auth?.currentUser?.uid
        if (uid.isNullOrBlank()) return null
        val contentType = context?.contentResolver?.getType(photoUri) ?: ""
        if (!contentType.startsWith("image/")) return null
        // Bounded read, same reason as the profile photo: the size guard must run while reading,
        // not after the whole file is already in memory.
        val bytes = BoundedImageRead.atMost(context?.contentResolver, photoUri, MAX_IMAGE_BYTES) ?: return null
        return try {
            val name = "kyc_${System.currentTimeMillis()}_${java.util.UUID.randomUUID()}.jpg"
            val ref = storage?.reference?.child("users/$uid/guarantors/$name") ?: return null
            ref.putBytes(bytes, imageMetadata()).await()
            ref.path
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "KYC photo upload failed: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    suspend fun getMyKycSubmissionState(): KycSubmissionSnapshot? {
        if (auth?.currentUser?.uid.isNullOrBlank()) return null
        return try {
            val result = com.google.firebase.functions.FirebaseFunctions.getInstance()
                .getHttpsCallable("getMyKycSubmissionState")
                .call(CallableContracts.payload("getMyKycSubmissionState")).await()
            val data = result.data as? Map<*, *> ?: return null
            val exists = data["exists"] as? Boolean ?: return null
            val status = data["status"] as? String
            val revision = data["revision"] as? String
            if (exists && (status.isNullOrBlank() || revision == null ||
                    !Regex("[0-9]{1,12}:[0-9]{1,9}").matches(revision))) return null
            KycSubmissionSnapshot(exists, status, revision)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "KYC state could not be confirmed: ${e.javaClass.simpleName}")
            null
        }
    }

    /** Server-authoritative quote workflow. Exceptions mean unconfirmed, never local success. */
    suspend fun submitConnectedQuote(jobId: String, proposedRateMinor: Long, proposedHours: Double, notes: String): Any? {
        val proposedRateMajor = Money.toMajorUnitsExact(proposedRateMinor) ?: return null
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        return functions.getHttpsCallable("submitQuote").call(CallableContracts.payload("submitQuote",
            "jobId" to jobId, "proposedRate" to proposedRateMajor, "proposedHours" to proposedHours, "notes" to notes
        )).await().data
    }

    suspend fun respondToConnectedQuote(quoteId: String, jobId: String, accept: Boolean,
        shownTerms: com.example.data.repository.QuoteApproval): Any? {
        val proposedRateMajor = shownTerms.rateMinor?.let(Money::toMajorUnitsExact) ?: return null
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        return functions.getHttpsCallable("respondToQuote").call(CallableContracts.payload("respondToQuote",
            "jobId" to jobId, "quoteId" to quoteId, "accept" to accept, "shownTerms" to mapOf(
                "id" to shownTerms.quoteId, "jobId" to shownTerms.jobId, "workerId" to shownTerms.workerId,
                "workerName" to shownTerms.workerName, "proposedRate" to proposedRateMajor,
                "proposedHours" to shownTerms.hours, "totalQuoteMinor" to shownTerms.totalMinor,
                "notes" to shownTerms.notes, "submittedAt" to shownTerms.submittedAt
            )
        )).await().data
    }

    suspend fun fetchConnectedQuoteState(jobId: String? = null): QuoteWorkflowState {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        return QuoteWorkflowDecoder.read(functions.getHttpsCallable("getQuoteState").call(
            if (jobId == null) CallableContracts.payload("getQuoteState")
            else CallableContracts.payload("getQuoteState", "jobId" to jobId)
        ).await().data)
    }

    suspend fun submitWorkerKycApplication(
        photoPaths: List<String>,
        dateOfBirth: String,
        adultConfirmed: Boolean,
        expectedRevision: String? = null
    ): Boolean {
        val uid = auth?.currentUser?.uid
        if (uid.isNullOrBlank()) return false
        if (photoPaths.isEmpty() || photoPaths.any { !it.startsWith("users/$uid/guarantors/") }) return false
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = if (expectedRevision != null) {
                functions.getHttpsCallable("resubmitWorkerKyc")
                    .call(CallableContracts.payload(
                        "resubmitWorkerKyc",
                        "photos" to photoPaths,
                        "dateOfBirth" to dateOfBirth,
                        "adultConfirmed" to adultConfirmed,
                        "expectedRevision" to expectedRevision
                    )).await()
            } else functions
                .getHttpsCallable("submitWorkerKyc")
                .call(
                    CallableContracts.payload(
                        "submitWorkerKyc",
                        "photos" to photoPaths,
                        "dateOfBirth" to dateOfBirth,
                        "adultConfirmed" to adultConfirmed
                    )
                ).await()
            val receipt = result.data as? Map<*, *>
            if (receipt == null) false else receipt["success"] == true && receipt["status"] == "SUBMITTED"
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // No evidence or identifier in logs; a lost response is unconfirmed, not proof of no write.
            Log.w("FirebaseService", "KYC submission could not be confirmed: ${e.javaClass.simpleName}")
            false
        }
    }

    /**
     * SUPERSEDED — retained only because deleting it is a separate change. Do not wire this up.
     *
     * This writes to `users/{uid}/kyc/`. The server submission callable does not accept that prefix: it
     * validates the supplied path against `users/{uid}/guarantors/`, which is what
     * [uploadKycVerificationPhoto] writes. Wiring this method to a screen would therefore put bytes in a
     * place the reviewer cannot legitimately read, and produce a submission the callable rejects.
     *
     * Its zero callers are the correct state, not a gap. AUDIT-KYC-UPLOAD was recorded as "Completed"
     * with the note "uploadKycDocument has zero callers ... wire the capture UI to a real Storage
     * upload", and that wiring was done — through [uploadKycVerificationPhoto]. Anyone reading the old
     * note and reaching for this function is being pointed at the wrong one, which is why this comment
     * says so instead of describing the method's behaviour.
     */
    suspend fun uploadKycDocument(userId: String, docType: String, fileBytes: ByteArray): String? {
        // AUDIT-R39: this was the last upload in the class with no authentication check at all --
        // no uid test, no size bound, no content-type test. `storage.rules` still refuses a write
        // to another user's prefix, so nothing could be exfiltrated; the defect is that an
        // unauthenticated or cross-account call reached Storage and came back as a generic
        // exception instead of the `null` every caller is written to handle. Matches its four
        // siblings now: the uid must be present and must be the user whose prefix is written.
        val uid = auth?.currentUser?.uid
        if (uid == null || uid.isBlank() || uid != userId) return null
        if (docType.isBlank()) return null
        val storageInstance = storage ?: return null
        return try {
            val fileName = "${docType}_${System.currentTimeMillis()}.jpg"
            val storageRef = storageInstance.reference.child("users/$userId/kyc/$fileName")
            storageRef.putBytes(fileBytes, imageMetadata()).await()
            storageRef.path
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "KYC document upload failed: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    suspend fun uploadQualificationEvidence(userId: String, evidenceType: String, fileBytes: ByteArray? = null, videoUrl: String? = null): String? {
        // AUDIT-R39: like `uploadKycDocument`, this trusted its caller for identity. The ViewModel
        // does resolve the uid from FirebaseAuth, so no rule was bypassed -- but an upload helper
        // must not depend on every future caller being as careful, which is precisely the bug the
        // guarantor upload had. All five uploads in this class now check the same thing.
        val uid = auth?.currentUser?.uid
        if (uid == null || uid.isBlank() || uid != userId) return null
        val storageInstance = storage ?: return null
        return try {
            val path = when (evidenceType) {
                "VIDEO" -> {
                    // AUDIT-R39: this branch returned a GENERATED storage path without uploading
                    // anything, so the caller persisted a path pointing at no object --
                    // qualification evidence that looks submitted and can never be opened. The
                    // video is a link the worker hosts elsewhere; nothing belongs in Storage.
                    // Returning null stops the caller rather than handing it a path that lies.
                    if (videoUrl.isNullOrBlank()) return null
                    return null
                }
                else -> {
                    if (fileBytes == null) return null
                    val fileName = "certificate_${System.currentTimeMillis()}.jpg"
                    val ref = storageInstance.reference.child("users/$userId/certificates/$fileName")
                    ref.putBytes(fileBytes, imageMetadata()).await()
                    ref.path
                }
            }
            path
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "Qualification evidence upload failed: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * REG-004: Uploads the signed-in user's profile photo to the public avatars bucket
     * scoped to their own UID (`avatars/{userId}/`, owner-only write per storage.rules)
     * and returns the download URL to persist on the profile.
     *
     * Returns null (fail closed) when [userId] is blank, Firebase Storage is unavailable,
     * or the upload/URL fetch fails. Only the resulting URL string is stored — image bytes
     * never touch Room or Firestore.
     */
    suspend fun uploadProfilePhoto(userId: String, photoUri: Uri): String? {
    // Fail closed if no authentication context or userId doesn't match auth
    val uid = auth?.currentUser?.uid
    if (uid == null || uid.isBlank() || uid != userId) return null

    // Validate content type - must be an image
    val contentType = context?.contentResolver?.getType(photoUri) ?: ""
    if (!contentType.startsWith("image/")) return null

    // F-14.1: the size limit used to be checked AFTER `readBytes()` had already materialised the
    // whole file in a ByteArray. The check then only decided whether to upload -- it never bounded
    // the memory the app spent deciding. A picked "image" is a URI the user chose, so its size is
    // attacker-controlled to the extent that a hostile or merely unusual content provider can hand
    // over gigabytes; the guard has to run while reading, not after. (`available()` was already and
    // correctly rejected here -- it returns a hint, not a length -- so the fix is a bounded read,
    // not a metadata read.)
    val bytes = BoundedImageRead.atMost(context?.contentResolver, photoUri, MAX_IMAGE_BYTES) ?: return null

    // Generate unique filename with timestamp
    val photoId = java.util.UUID.randomUUID().toString()
    val timestamp = System.currentTimeMillis()
    val fileName = "profile_${timestamp}_${photoId}"

    // Upload to storage/avatars/{userId}/profile_{timestamp}_{photoId}
    try {
        val storageRef = storage?.reference?.child("avatars/${userId}/${fileName}") ?: return null
        val uploadTask = storageRef.putBytes(bytes, imageMetadata()).await()
        val downloadUrl = storageRef.downloadUrl.await()
        return downloadUrl.toString()
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (e: Exception) {
        // Avoid logging sensitive info - use generic error
        Log.d("FirebaseService", "uploadProfilePhoto failed: upload error")
        return null
    }
}

    /** Upload into the separate public-profile prefix; this never reuses or exposes the account avatar. */
    suspend fun uploadPublicProviderPhoto(userId: String, photoUri: Uri): String? {
        val uid = auth?.currentUser?.uid
        if (uid.isNullOrBlank() || uid != userId) return null
        val resolver = context?.contentResolver ?: return null
        val contentType = resolver.getType(photoUri)?.lowercase() ?: return null
        val extension = when (contentType) {
            "image/jpeg" -> "jpg"
            "image/png" -> "png"
            "image/webp" -> "webp"
            else -> return null
        }
        val bytes = BoundedImageRead.atMost(resolver, photoUri, MAX_PUBLIC_PROFILE_PHOTO_BYTES) ?: return null
        val photoId = UUID.randomUUID().toString().replace("-", "")
        val objectPath = "public_provider_photos/$uid/$photoId.$extension"
        return try {
            val ref = storage?.reference?.child(objectPath) ?: return null
            val metadata = StorageMetadata.Builder().setContentType(contentType).build()
            ref.putBytes(bytes, metadata).await()
            ref.path
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "Public provider photo upload failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * SEC-008 / AUDIT-C-PHOTO: uploads a job photo under `jobs/{jobId}/<slot>/…` and returns its
     * download URL, or null when nothing was filed.
     *
     * The work lives in [JobProofPhotoUploader]; this is the stable entry point the repository calls.
     * It returned a URL only after the object was written before this change too — what it did NOT
     * have was any participation check, so the caller learned about a refusal as an opaque Storage
     * error after the bytes had already been handed over. See the uploader for the full contract.
     */
    suspend fun uploadJobPostPhoto(
        jobId: String,
        photoUri: Uri,
        slot: String = ProofPhotoPaths.INITIAL_PHOTOS
    ): String? = proofPhotoUploader.upload(jobId, photoUri, slot)

    /** Initial-photo recovery uses a stable object name and validates existing immutable metadata. */
    suspend fun uploadJobPostPhotoIdempotently(
        jobId: String,
        photoUri: Uri,
        objectName: String
    ): JobProofPhotoUploader.UploadOutcome = proofPhotoUploader.uploadIdempotently(
        jobId,
        photoUri,
        ProofPhotoPaths.INITIAL_PHOTOS,
        objectName
    )

    /** Snapshot persisted read grants so Room can release only URIs with no durable upload owner. */
    fun persistedReadUriGrantUris(): List<Uri> {
        val resolver = context?.contentResolver ?: return emptyList()
        return try {
            resolver.persistedUriPermissions
                .asSequence()
                .filter { it.isReadPermission }
                .map { it.uri }
                .distinct()
                .toList()
        } catch (_: Exception) {
            // Recovery is best-effort; do not log the selected URI or block app startup.
            emptyList()
        }
    }

    /** Releases the Photo Picker's persisted read grant after its bytes are safely uploaded. */
    fun releasePersistedPhotoPermission(uri: Uri): Boolean {
        val resolver = context?.contentResolver ?: return false
        return try {
            resolver.releasePersistableUriPermission(
                uri,
                android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
            true
        } catch (_: SecurityException) {
            // Providers may not have issued a persistable grant; no sensitive URI is logged.
            true
        } catch (_: IllegalArgumentException) {
            // A grant may already have been released by the picker/provider.
            true
        } catch (_: Exception) {
            // Keep the local URI so a later recovery pass can retry grant release.
            false
        }
    }

    /**
     * Requirement 39: upload and then RECORD the evidence on the server.
     *
     * Two steps, in this order, because each one is worthless without the other: the upload without the
     * server record leaves the photograph as a client-held URL that no operator and no release decision can
     * see, which is exactly the state this requirement exists to end.
     *
     * Returns the URL to store on the job row, or null when nothing was filed. Never a placeholder -- the
     * defect this replaces assigned the literal `"img_after_repair"` and reported it as an upload.
     */
    suspend fun uploadCompletionEvidence(
        jobId: String,
        photoUri: Uri,
        slot: String
    ): String? {
        val uploaded = proofPhotoUploader.uploadDetailed(jobId, photoUri, slot) ?: return null
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions
                .getHttpsCallable("fileCompletionEvidence")
                .call(
                    CallableContracts.payload(
                        "fileCompletionEvidence",
                        "jobId" to jobId,
                        "slot" to slot.uppercase(),
                        // The PATH, not the URL: the server binds the photo to its job and slot by prefix.
                        "storagePath" to uploaded.objectPath
                    )
                )
                .await()
            uploaded.downloadUrl
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // The file is uploaded but NOT recorded. Returning the URL would put a photograph on the job
            // row that the server does not know about, and the release gate would refuse a job that looks
            // evidenced on screen. Null is the honest answer.
            Log.w("FirebaseService", "fileCompletionEvidence failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * REG-002: Reads back the caller's own guarantor submission so the app can show the
     * admin decision (status, feedback, NIN verification result). Returns null when offline,
     * unauthenticated or when nothing has been filed yet.
     */
    suspend fun fetchGuarantorSubmission(workerId: String): Map<String, Any>? {
        val db = firestore ?: return null
        if (workerId.isBlank()) return null
        return try {
            val doc = db.collection("guarantor_submissions").document(workerId).get().await()
            if (doc.exists()) doc.data else null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            null
        }
    }

    /**
     * REG-002: Uploads one guarantor-verification photograph into the private verification
     * prefix `users/{workerId}/guarantors/{slot}_{timestamp}.jpg`.
     *
     * [slot] is restricted to the three known purposes ("guarantor", "with_worker",
     * "group") so document ids can never steer the write into another folder. The owner may
     * write only inside their own prefix (storage.rules), uploads are image-only and capped,
     * and there is no public read on that prefix anywhere.
     *
     * Returns the Storage **path** — deliberately never a download/signed URL: storing a
     * URL would hand out a bearer token for another person's identity photographs. The
     * admin review function resolves bytes from the path with Admin privileges.
     *
     * Fail closed: null when the caller or slot is invalid, when Storage is unavailable, or
     * on any upload error. The failure message is scrubbed before logging so identifiers in
     * a URI cannot reach logcat.
     */
    suspend fun uploadGuarantorPhoto(workerId: String, slot: String, photoUri: Uri): String? {
        if (workerId.isBlank() || photoUri.toString().isBlank()) return null
        if (slot !in GuarantorValidators.PHOTO_SLOTS) return null
        // AUDIT-R39: every sibling upload in this class checks who is doing the uploading;
        // this one did not. `storage.rules` already refuses a write to another user's prefix,
        // so nothing could be stolen with it -- the failure mode was a generic exception from
        // the storage layer instead of the fail-closed `null` the caller expects. Same shape as
        // `uploadProfilePhoto`: a uid must be present AND be this worker's.
        val uid = auth?.currentUser?.uid
        if (uid == null || uid.isBlank() || uid != workerId) return null
        val storageInstance = storage ?: return null
        return try {
            val storageRef = storageInstance.reference
                .child("users/$workerId/guarantors/${slot}_${System.currentTimeMillis()}.jpg")
            storageRef.putFile(photoUri).await()
            storageRef.path
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Guarantor photo upload failed: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * FULL-039: retired direct-write overload. It cannot meet the authoritative intake/consent/
     * uniqueness contract and the Firestore rules already deny these writes. Fail without SDK or
     * consent side effects; never fall back here after an unconfirmed callable response. The live
     * repository uses the typed overload with consentVersion, not this workerId signature.
     */
    @Deprecated("Use the server-callable overload with consentVersion; direct filing is retired")
    @Suppress("UNUSED_PARAMETER")
    suspend fun submitGuarantorVerification(
        workerId: String,
        guarantors: List<GuarantorEntity>,
        groupPhotoStoragePath: String
    ): Boolean {
        return false
    }

    fun streamChatMessages(jobId: String): Flow<List<Map<String, Any>>> =
        streamChatHistory(jobId).map { it.items }

    /** FULL-029: errors and cached snapshots are visible states, not a silent empty thread. */
    fun streamChatHistory(jobId: String): Flow<ChatHistoryRead<Map<String, Any>>> = callbackFlow {
        val db = firestore
        val viewerUid = auth?.currentUser?.uid
        if (db == null || viewerUid == null || jobId.isBlank() || '/' in jobId) {
            close(IllegalStateException("Chat is unavailable"))
            return@callbackFlow
        }
        val listener = try {
            db.collection("jobs").document(jobId).collection("messages")
                .orderBy("timestamp")
                .orderBy(com.google.firebase.firestore.FieldPath.documentId())
                .limitToLast(CHAT_STREAM_LIMIT)
                .addSnapshotListener(com.google.firebase.firestore.MetadataChanges.INCLUDE) { snapshot, error ->
                    if (error != null) {
                        close(error)
                    } else if (auth?.currentUser?.uid != viewerUid) {
                        close(IllegalStateException("Chat account changed"))
                    } else if (snapshot != null) {
                        trySend(ChatHistoryRead(
                            items = snapshot.documents.mapNotNull { doc -> doc.data?.plus("docId" to doc.id) },
                            fromCache = snapshot.metadata.isFromCache || snapshot.metadata.hasPendingWrites()
                        ))
                    }
                }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            close(e)
            return@callbackFlow
        }
        awaitClose { listener.remove() }
    }

    /**
     * One SERVER page strictly before the oldest displayed timestamp/document-name pair. Both
     * fields are needed when messages share a millisecond. Value cursors survive retention deleting
     * the cursor document; no extra document probe or local-cache end-of-history inference.
     */
    suspend fun loadOlderChatHistory(
        jobId: String,
        before: ChatHistoryCursor?
    ): ChatHistoryPage<Map<String, Any>> = kotlinx.coroutines.withTimeout(20_000L) {
        val db = firestore ?: error("Chat is unavailable")
        val viewerUid = auth?.currentUser?.uid ?: error("Sign in to read chat")
        require(jobId.isNotBlank() && '/' !in jobId)
        require(before == null || (before.id.isNotBlank() && '/' !in before.id))
        val messages = db.collection("jobs").document(jobId).collection("messages")
        var query: Query = messages.orderBy("timestamp", Query.Direction.DESCENDING)
            .orderBy(com.google.firebase.firestore.FieldPath.documentId(), Query.Direction.DESCENDING)
        if (before != null) {
            chatTimestamp(before.timestamp)
            // A document-ID VALUE bound takes a plain ID string, not a DocumentReference.
            query = query.startAfter(before.timestamp, before.id)
        }
        check(auth?.currentUser?.uid == viewerUid) { "Chat account changed" }
        val snapshot = query.limit(101).get(com.google.firebase.firestore.Source.SERVER).await()
        check(auth?.currentUser?.uid == viewerUid) { "Chat account changed" }
        ChatHistoryPage(
            items = snapshot.documents.take(100).reversed().map { doc ->
                (doc.data ?: error("Chat document is unavailable")) + ("docId" to doc.id)
            },
            hasMore = snapshot.size() > 100
        )
    }

    /**
     * FULL-029: append once at a stable ID. Reading an identical existing document acknowledges an
     * uncertain prior commit without an update (chat rules are append-only). A conflicting document
     * is never overwritten. Firestore transactions fail offline; no offline/local acknowledgement.
     */
    suspend fun sendChatMessage(request: ChatSendRequest): Boolean {
        val db = firestore ?: return false
        val senderId = request.senderId
        val jobId = request.jobId
        val text = request.text
        if (auth?.currentUser?.uid != senderId || senderId.isBlank() || text.isBlank() ||
            jobId.isBlank() || '/' in jobId || request.messageId.isBlank() ||
            '/' in request.messageId || request.timestamp <= 0) return false
        return try {
            val messageData = mapOf(
                "senderId" to senderId,
                "text" to maskPhoneNumbers(text),
                "timestamp" to request.timestamp,
                "jobId" to jobId
            )
            val ref = db.collection("jobs").document(jobId)
                .collection("messages").document(request.messageId)
            val confirmed = db.runTransaction { transaction ->
                check(auth?.currentUser?.uid == senderId) { "Chat account changed" }
                val existing = transaction.get(ref)
                if (existing.exists()) {
                    messageData.all { (field, value) -> existing.get(field) == value }
                } else {
                    transaction.set(ref, messageData)
                    true
                }
            }.await()
            confirmed && auth?.currentUser?.uid == senderId
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "Chat delivery unconfirmed: ${e.javaClass.simpleName}")
            false
        }
    }

    /**
     * GAP-010: submit a licence reference for a regulated trade.
     *
     * The client cannot write `trade_licences` -- the rules refuse every client write, because a
     * worker who could write that document would write `status: "APPROVED"` and the quote gate would
     * be decoration. So the reference goes through the callable, which validates it and stores it
     * PENDING. Returns the server's own sentence on success, or a message to show on refusal.
     */
    suspend fun submitTradeLicence(trade: String, reference: String): String? {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        return try {
            functions.getHttpsCallable("submitTradeLicence")
                .call(
                    CallableContracts.payload(
                        "submitTradeLicence",
                        "trade" to trade,
                        "reference" to reference
                    )
                )
                .await()
            null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // The server's refusal is written for the person and names what to fix; a generic
            // sentence would turn "that reference is too short" into "something went wrong".
            (e as? FirebaseFunctionsException)?.message ?: CrashSafeReporting.message(e)
        }
    }

    /**
     * GAP-010: the reviewer's worklist, from the server.
     *
     * Empty on failure rather than throwing, matching [getPendingVerificationQueue]: a licensing desk
     * that cannot reach the server shows an empty queue, and the screen's own error line carries the
     * reason. Returning an exception here would make the desk look broken rather than unreachable.
     */
    suspend fun getTradeLicenceQueue(): Result<List<LicenceQueueRow>> {
        val callable = "getTradeLicenceQueue"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(CallableContracts.payload(callable))
                .await()
            val data = result.data as? Map<*, *>
            val rows = (data?.get("rows") as? List<*>).orEmpty().mapNotNull { raw ->
                val row = raw as? Map<*, *> ?: return@mapNotNull null
                val workerUid = row["workerUid"] as? String ?: return@mapNotNull null
                val trade = row["trade"] as? String ?: return@mapNotNull null
                LicenceQueueRow(
                    workerUid = workerUid,
                    trade = trade,
                    reference = row["reference"] as? String ?: "",
                    status = row["status"] as? String ?: "PENDING",
                    submittedAt = (row["submittedAt"] as? Number)?.toLong() ?: 0L,
                    expiresAt = (row["expiresAt"] as? Number)?.toLong() ?: 0L,
                    awaitingDecision = row["awaitingDecision"] as? Boolean ?: false,
                    expired = row["expired"] as? Boolean ?: false,
                    reviewNote = row["reviewNote"] as? String ?: ""
                )
            }
            Result.success(rows)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: FirebaseFunctionsException) {
            // The server's refusal names the missing capability, which is what the operator needs to
            // be told. A generic sentence would hide "your role does not include verification.licence".
            Result.failure(IllegalStateException(e.message ?: "Could not load the licence queue."))
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            Result.failure(IllegalStateException("We could not reach the server, so the queue is not loaded."))
        }
    }

    /**
     * GAP-010: record a reviewer's decision on a licence.
     *
     * Returns null on success and the server's sentence on refusal, matching [submitTradeLicence]:
     * a rejection with no reason is refused by the server precisely so the worker can correct the
     * reference, and replacing that sentence with a generic one would destroy the point of requiring
     * it.
     */
    suspend fun reviewTradeLicence(
        workerUid: String,
        trade: String,
        status: String,
        note: String,
        expiresAt: Long
    ): String? {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("reviewTradeLicence")
                .call(
                    CallableContracts.payload(
                        "reviewTradeLicence",
                        "workerUid" to workerUid,
                        "trade" to trade,
                        "status" to status,
                        "note" to note,
                        "expiresAt" to expiresAt
                    )
                )
                .await()
            null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            (e as? FirebaseFunctionsException)?.message ?: CrashSafeReporting.message(e)
        }
    }

    /**
     * GAP-008 AC2: record the age confirmation, server-stamped.
     *
     * THE TIMESTAMP IS THE SERVER'S, deliberately. `users/{uid}` is client-writable, but the three
     * fields this callable writes are refused to a client by `firestore.rules` -- a client-writable
     * confirmation could be stamped before the policy it agrees to, which is a record that says the
     * person accepted terms that did not exist yet.
     *
     * Returns null on success and the server's sentence on refusal, matching the other callables in
     * this file: the refusal names what to do, and replacing it with a generic message would turn
     * "confirm you are 18 or older" into "something went wrong".
     */
    suspend fun confirmAgeEligibility(): String? {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions.getHttpsCallable("confirmAgeEligibility")
                .call(
                    CallableContracts.payload(
                        "confirmAgeEligibility",
                        "adultConfirmed" to true
                    )
                )
                .await()
            null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            (e as? FirebaseFunctionsException)?.message ?: CrashSafeReporting.message(e)
        }
    }

    /**
     * GAP-007 AC4: the reports THIS user filed, read from the server.
     *
     * WHY THE SERVER AND NOT THE LOCAL TABLE. The app has a Room `reports` table and a
     * `getReportsByUser` query over it, which makes it look like the history already exists. It does
     * not, for two independent reasons:
     *
     *   1. [reportUser] is the ONLY writer of a local row, and it writes one after the server
     *      accepts. But [reportMessage] -- reporting harassment inside a job conversation, which is
     *      the case this whole feature exists for -- deliberately writes NO local row, because the
     *      evidence is the server's copy of the message and a device row would be a weaker second
     *      record. A history built on the local table would therefore OMIT every message report: the
     *      victim of harassment would open "my reports" and find the one thing missing.
     *   2. A local row survives only this install. The report is the server's; the row is a cache.
     *
     * The query is the same shape as the rule at `reports/{reportId}`: read is allowed when
     * `isAdmin()` or `resource.data.reportedBy == request.auth.uid`. A client-side `whereEqualTo` is
     * a convenience, NOT the protection -- if this filter were removed, the rule would still refuse
     * somebody else's report. Ordered by `createdAt` descending so the newest is at the top, and
     * bounded: this is a history view, not a full export.
     */
    fun streamMyReports(reporterUid: String): Flow<List<ReportHistoryItem>> = callbackFlow {
        val db = firestore
        if (db == null || reporterUid.isBlank()) {
            awaitClose { }
            return@callbackFlow
        }
        try {
            val listener = db.collection("reports")
                .whereEqualTo("reportedBy", reporterUid)
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .limit(REPORT_HISTORY_LIMIT)
                .addSnapshotListener { snapshot, error ->
                    if (error != null) {
                        // A missing composite index (reportedBy + createdAt) arrives HERE, as a
                        // FAILED_PRECONDITION, and the only visible symptom would be a history that
                        // silently stays empty. Named explicitly so the next reader of a log does not
                        // have to guess.
                        Log.d(
                            "FirebaseService",
                            "Firestore report history snapshot (a missing composite index on " +
                                "reports(reportedBy, createdAt) surfaces here): " +
                                CrashSafeReporting.message(error)
                        )
                        return@addSnapshotListener
                    }
                    if (snapshot != null) {
                        trySend(snapshot.documents.mapNotNull { doc -> doc.toReportHistoryItem() })
                    }
                }
            awaitClose { listener.remove() }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Firestore report history listener: ${CrashSafeReporting.message(e)}")
            awaitClose { }
        }
    }

    /**
     * GAP-007 AC4: read one `reports/{id}` document into the view model's own row type.
     *
     * `createdAt`/`slaDueAt` are written by `reports.ts` as `Date.now()` -- a NUMBER, not a Firestore
     * Timestamp. Reading `getLong` alone would therefore work for every document this server writes
     * and silently produce 0 for any document written by a Console edit or an older client, which
     * then sorts as "1970" and shows a deadline that has always been in the past. Both are accepted.
     *
     * Every other field is defensively coerced: a Firestore document is external input, and one
     * unexpected type must not blank the whole history.
     */
    private fun DocumentSnapshot.toReportHistoryItem(): ReportHistoryItem? {
        val data = data ?: return null
        fun text(key: String): String = (data[key] as? String)?.trim().orEmpty()
        // `reports.ts` writes these as `Date.now()` -- a NUMBER. A document edited by hand in the
        // console carries a Timestamp instead, and reading that as a number would silently yield 0,
        // which sorts as 1970 and renders a deadline that has always been in the past.
        //
        // The class is `com.google.firebase.Timestamp`, NOT `com.google.firebase.firestore.Timestamp`.
        // Only the former resolves in this build -- the firestore-package one is not KGP-visible, and
        // importing it fails the Android compile. Line ~1155 of this same file already reads a
        // deadline with the fully-qualified correct type; this follows it.
        fun millis(key: String): Long = when (val raw = data[key]) {
            is Number -> raw.toLong()
            is com.google.firebase.Timestamp -> raw.toDate().time
            else -> 0L
        }
        val id = id.ifBlank { return null }
        return ReportHistoryItem(
            id = id,
            subjectUid = text("subjectUid"),
            subjectName = text("subjectName"),
            jobId = text("jobId"),
            category = ReportCategories.normalise(text("category")),
            // NOT normalised: see ReportHistoryItem.status -- an unrecognised status is the server
            // saying something this build does not know about, which is information, not an error.
            status = text("status").ifBlank { ReportCategories.OPEN },
            priority = text("priority"),
            details = text("details"),
            createdAt = millis("createdAt"),
            slaDueAt = millis("slaDueAt"),
            outcome = text("outcome"),
            messageRef = data["messageRef"] != null
        )
    }

    private fun maskPhoneNumbers(text: String): String {
        val phoneRegex = Regex("(\\+?\\d{3}[-.\\s]?\\d{3}[-.\\s]?\\d{4,6})")
        return phoneRegex.replace(text) { "[Phone Masked]" }
    }

    /**
     * R09-P2-02: record the account-level consent receipt server-side, and report what happened.
     *
     * The callable validates the policy version and all three grants; a client boolean is not
     * accepted as evidence. The result is returned rather than swallowed, because the policy sheet
     * must not close on a consent that was never written.
     */
    suspend fun recordConsent(version: String): ConsentOutcome {
        if (version.isBlank()) return ConsentOutcome.Failed("No policy version to record.")
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("recordConsent")
                .call(
                    CallableContracts.payload(
                        "recordConsent",
                        "version" to version,
                        "grants" to ConsentVersions.PRIVACY_GRANTS.associateWith { true }
                    )
                )
                .await()
            val data = result.data as? Map<*, *> ?: return ConsentOutcome.Failed(CONSENT_FAILURE)
            val recorded = data["acceptedAt"] as? Number
            ConsentOutcome.Recorded(
                version = data["version"] as? String ?: version,
                recordedAtMillis = recorded?.toLong() ?: System.currentTimeMillis(),
                currentVersion = data["currentVersion"] as? String ?: version
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "recordConsent failed: ${e.javaClass.simpleName}")
            ConsentOutcome.Failed(CONSENT_FAILURE)
        }
    }

    /**
     * R09-P2-02: record the third-party guarantor consent before the guarantor documents are filed.
     *
     * The guarantors' NINs, phones and photographs are other people's personal data. The worker's own
     * acceptance says nothing about them, so this is a separate receipt, written by the server with
     * its own version and timestamp. Filing is refused unless this succeeds.
     */
    suspend fun recordGuarantorConsent(version: String, guarantorCount: Int): Long? {
        if (version.isBlank() || guarantorCount < 1) return null
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("recordGuarantorConsent")
                .call(
                    CallableContracts.payload(
                        "recordGuarantorConsent",
                        "version" to version,
                        "guarantorCount" to guarantorCount,
                        "confirmed" to true
                    )
                )
                .await()
            val data = result.data as? Map<*, *> ?: return null
            (data["recordedAt"] as? Number)?.toLong()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "recordGuarantorConsent failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * R09: withdraw consent. The receipt is kept and the revocation is added — a consent history that
     * can be deleted proves nothing. Requires a fresh sign-in, enforced by the callable.
     */
    suspend fun withdrawConsent(version: String, reason: String): ConsentOutcome {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("withdrawConsent")
                .call(
                    CallableContracts.payload(
                        "withdrawConsent",
                        "version" to version,
                        "reason" to reason
                    )
                )
                .await()
            val data = result.data as? Map<*, *> ?: return ConsentOutcome.Failed(WITHDRAWAL_FAILURE)
            ConsentOutcome.Recorded(
                version = data["version"] as? String ?: version,
                recordedAtMillis = (data["revokedAt"] as? Number)?.toLong() ?: System.currentTimeMillis(),
                currentVersion = version
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "withdrawConsent failed: ${e.javaClass.simpleName}")
            ConsentOutcome.Failed(WITHDRAWAL_FAILURE)
        }
    }

    /**
     * REM-098: stop ONE optional purpose (marketing) without revoking the whole consent.
     *
     * Deliberately not `withdrawConsent`: that one ends the lawful basis for the service, and a person
     * who does not want marketing must not have to give up their account's standing to get it. The
     * server writes `{ granted: false, decidedAt }` on that one purpose and leaves the required
     * consents -- and every other optional purpose -- untouched.
     */
    suspend fun withdrawOptionalConsent(version: String, purpose: String): ConsentOutcome {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable("withdrawOptionalConsent")
                .call(
                    CallableContracts.payload(
                        "withdrawOptionalConsent",
                        "version" to version,
                        "purpose" to purpose
                    )
                )
                .await()
            val data = result.data as? Map<*, *> ?: return ConsentOutcome.Failed(OPTIONAL_WITHDRAWAL_FAILURE)
            ConsentOutcome.Recorded(
                version = data["version"] as? String ?: version,
                // The server does not return a timestamp for this one; the record it wrote carries its
                // own `decidedAt`, and the client only needs a receipt to show.
                recordedAtMillis = System.currentTimeMillis(),
                currentVersion = version
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "withdrawOptionalConsent failed: ${e.javaClass.simpleName}")
            ConsentOutcome.Failed(OPTIONAL_WITHDRAWAL_FAILURE)
        }
    }

    /**
     * REM-044 / R09-P2-03: the data-subject access export, as the server builds it.
     *
     * The JSON is produced entirely on the server (third-party NINs masked, storage paths dropped), so
     * the client cannot add to or invent the contents of the export.
     */
    suspend fun exportMyData(requestId: String): String? {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("exportMyData")
                .call(CallableContracts.payload("exportMyData", "requestId" to requestId))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: return null
            org.json.JSONObject(data).toString(2)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // The message can carry a project id or a URL; the class name cannot.
            Log.e("FirebaseService", "exportMyData failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * INT-012: request a correction to one correctable profile field.
     *
     * A request, not a write: the server validates [field] against its allowlist, reads the current
     * value from the record itself (a client-supplied "current" value could be invented), and an
     * operator decides with an audit trail. Identity/role/suspension fields are refused server-side
     * with an explanation -- this wrapper surfaces that sentence rather than mapping it.
     */
    suspend fun requestDataCorrection(
        field: String,
        requestedValue: String,
        explanation: String
    ): DataCorrectionOutcome {
        val callable = "requestDataCorrection"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(
                    CallableContracts.payload(
                        callable,
                        "field" to field,
                        "requestedValue" to requestedValue,
                        "explanation" to explanation
                    )
                )
                .await()
            val data = result.data as? Map<*, *>
            val requestId = data?.get("requestId") as? String
            if (requestId.isNullOrBlank()) {
                DataCorrectionOutcome.Rejected("The server did not return the request it recorded.")
            } else {
                DataCorrectionOutcome.Requested(
                    requestId = requestId,
                    dueAtMillis = (data?.get("dueAt") as? Number)?.toLong()
                )
            }
        } catch (e: FirebaseFunctionsException) {
            DataCorrectionOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "Your correction request could not be recorded."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            DataCorrectionOutcome.Rejected("We could not reach the server, so nothing was requested.")
        }
    }

    /** INT-012: withdraw your own still-open correction request. */
    suspend fun withdrawDataCorrection(requestId: String): DataCorrectionOutcome {
        val callable = "withdrawDataCorrection"
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions.getHttpsCallable(callable)
                .call(CallableContracts.payload(callable, "requestId" to requestId))
                .await()
            val data = result.data as? Map<*, *>
            DataCorrectionOutcome.Withdrawn(
                requestId = data?.get("requestId") as? String ?: requestId
            )
        } catch (e: FirebaseFunctionsException) {
            DataCorrectionOutcome.Rejected(
                e.message?.takeIf { it.isNotBlank() }
                    ?: "Your correction request could not be withdrawn."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "$callable failed: ${e.javaClass.simpleName}")
            DataCorrectionOutcome.Rejected("We could not reach the server, so nothing was withdrawn.")
        }
    }

    /**
     * Requirement 50: ask for a copy of your own information.
     *
     * Returns the request id and the sentence to show the person. The sentence is the SERVER's, so the app
     * cannot upgrade a refusal into a promise -- the same rule as the bug-report reference.
     */
    suspend fun requestDataAccess(reason: String): Pair<String?, String> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("requestDataAccess")
                .call(CallableContracts.payload("requestDataAccess", "reason" to reason))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            val requestId = data["requestId"] as? String
            if (requestId == null) {
                Pair(null, "We could not record the request. Please try again.")
            } else {
                Pair(
                    requestId,
                    "We have your request. We will confirm it is you before we send anything, " +
                        "and answer within 30 days."
                )
            }
        } catch (e: Exception) {
            Pair(null, CrashSafeReporting.message(e) ?: "We could not record the request.")
        }
    }

    /**
     * Requirement 50: where has MY request got to?
     *
     * Reading your own request is the other half of asking: a request with a deadline the person cannot
     * see is one they cannot tell has been missed. `CANCEL` is the same callable because it is the same
     * relationship to the same record, and splitting it would mean two authorisation paths to keep in
     * step.
     */
    suspend fun getMyDataAccessRequest(
        requestId: String,
        cancel: Boolean = false,
        exportDeliveryRef: String? = null
    ): Pair<String?, String> {
        require(!cancel || exportDeliveryRef == null) { "Choose cancel or acknowledge, not both" }
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val args = mutableMapOf<String, Any>("requestId" to requestId)
            if (cancel) args["action"] = "CANCEL"
            // Explicit consumer acknowledgement only; downloading/serialising JSON must not auto-ack.
            if (exportDeliveryRef != null) {
                args["action"] = "ACKNOWLEDGE_EXPORT"
                args["deliveryRef"] = exportDeliveryRef
            }
            val result = functions
                .getHttpsCallable("getMyDataAccessRequest")
                .call(CallableContracts.payload("getMyDataAccessRequest", *args.toList().toTypedArray()))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            val label = data["statusLabel"] as? String
            Pair(label ?: (data["status"] as? String), "")
        } catch (e: Exception) {
            Pair(null, CrashSafeReporting.message(e) ?: "We could not check your request.")
        }
    }

    /**
     * Requirement 50: the operator half — verify or refuse an access request.
     *
     * Gated server-side by `privacy.request.read`, which until now was granted to `support_officer` and
     * gated no callable at all. The result carries the outcome, never an optimistic one.
     */
    suspend fun decideDataAccessRequest(
        requestId: String,
        action: String,
        method: String = "",
        reason: String = ""
    ): Pair<Boolean, String> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val args = mutableMapOf<String, Any>("requestId" to requestId, "action" to action)
            if (method.isNotBlank()) args["method"] = method
            if (reason.isNotBlank()) args["reason"] = reason
            val result = functions
                .getHttpsCallable("decideDataAccessRequest")
                .call(CallableContracts.payload("decideDataAccessRequest", *args.toList().toTypedArray()))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            val status = data["status"] as? String
            if (status == null) {
                Pair(false, "The request was not updated. Please try again.")
            } else {
                Pair(true, "Request is now $status.")
            }
        } catch (e: Exception) {
            Pair(false, CrashSafeReporting.message(e) ?: "The request was not updated.")
        }
    }

    /** Requirement 38: the caller's own invite code. Never anybody else's. */
    suspend fun getMyReferralCode(): String? {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getMyReferralCode")
                .call(CallableContracts.payload("getMyReferralCode"))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            data["code"] as? String
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getMyReferralCode failed: ${e.javaClass.simpleName}")
            null
        }
    }

    /**
     * Requirement 38: accept an invitation.
     *
     * The refusal sentence comes from the server, so the app cannot turn a blocked self-referral into a
     * success message.
     */
    suspend fun acceptReferral(code: String): Pair<Boolean, String> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            functions
                .getHttpsCallable("acceptReferral")
                .call(CallableContracts.payload("acceptReferral", "code" to code))
                .await()
            Pair(true, "Invitation accepted. Thank you.")
        } catch (e: Exception) {
            Pair(false, CrashSafeReporting.message(e) ?: "We could not use that invite code.")
        }
    }

    /** Requirement 38: counts only. The server returns no list of invitees, by design. */
    suspend fun getMyReferrals(): Map<String, Any?> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getMyReferrals")
                .call(CallableContracts.payload("getMyReferrals"))
                .await()
            @Suppress("UNCHECKED_CAST")
            (result.data as? Map<String, Any?>) ?: emptyMap()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getMyReferrals failed: ${e.javaClass.simpleName}")
            emptyMap()
        }
    }

    /**
     * Requirement 37: save or unsave a worker.
     *
     * Returns the server's `saved` flag rather than assuming success: the server refuses a suspended or
     * unverified provider, and the button must reflect that rather than showing a saved state that does
     * not exist.
     */
    suspend fun toggleSavedWorker(providerId: String, save: Boolean): Pair<Boolean, String> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("toggleSavedWorker")
                .call(
                    CallableContracts.payload(
                        "toggleSavedWorker",
                        "providerId" to providerId,
                        "save" to save
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            if (data["saved"] == true) {
                Pair(true, if (save) "Saved. Only you can see this list." else "Removed from your saved workers.")
            } else {
                Pair(false, "We could not change your saved workers.")
            }
        } catch (e: Exception) {
            Pair(false, CrashSafeReporting.message(e) ?: "We could not change your saved workers.")
        }
    }

    /**
     * Requirement 37: the resident's saved list.
     *
     * Returns plain maps keyed by the fields the screen renders. `district` is coarse on purpose -- the
     * brief forbids revealing a worker's precise location, and a favourites list is not a reason to.
     */
    suspend fun getSavedWorkers(): List<Map<String, Any?>> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getSavedWorkers")
                .call(CallableContracts.payload("getSavedWorkers"))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any?> ?: emptyMap()
            @Suppress("UNCHECKED_CAST")
            (data["workers"] as? List<Map<String, Any?>>) ?: emptyList()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getSavedWorkers failed: ${e.javaClass.simpleName}")
            emptyList()
        }
    }

    /**
     * REM-023 / GAP-006: ask the server what this account may do.
     *
     * Never trust a local flag for this decision, and never infer it from an exception either: the previous
     * version returned `false` for EVERY failure, including a network blip, so an operator whose phone
     * dropped signal was shown "you are not an administrator". `AdminAccess.Unavailable` is a distinct
     * state precisely so the UI can say "could not check" instead of asserting something false.
     *
     * Returns the rich model rather than a boolean because the console needs to know WHICH controls to
     * render. A `support_officer` and a `super_admin` both used to receive `true` and were shown all 27.
     */
    suspend fun checkAdminAccess(forceRefreshToken: Boolean = false): AdminAccess {
        return try {
            if (forceRefreshToken) {
                // Custom claims live in the ID token. Asking getAdminAccess with an old token can return a
                // role the server has already removed, so refresh first and never fall back to that token.
                val currentUser = auth?.currentUser ?: return AdminAccess.NotAdmin
                currentUser.getIdToken(true).await()
            }
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getAdminAccess")
                .call(CallableContracts.payload("getAdminAccess"))
                .await()
            AdminAccessParser.parse(result.data)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "checkAdminAccess failed: ${CrashSafeReporting.message(e)}")
            AdminAccessParser.fromFailure(errorCodeOf(e))
        }
    }

    /** The callable error code, if this exception carries one. Never the message: it can name internals. */
    private fun errorCodeOf(e: Exception): String? =
        (e as? com.google.firebase.functions.FirebaseFunctionsException)?.code?.name?.lowercase()

    suspend fun getPendingVerificationQueue(): List<Map<String, Any>> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getPendingVerificationQueue")
                .call(CallableContracts.payload("getPendingVerificationQueue"))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            @Suppress("UNCHECKED_CAST")
            data["applications"] as? List<Map<String, Any>> ?: emptyList()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun reviewWorkerApplication(userId: String, decision: String, feedback: String): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("reviewWorkerApplication")
                .call(
                    CallableContracts.payload(
                        "reviewWorkerApplication",
                        "userId" to userId,
                        "decision" to decision,
                        "feedback" to feedback
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["success"] as? Boolean ?: false
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            false
        }
    }

    /**
     * Activate or suspend a worker.
     *
     * [reason] is not optional and not decorative: the server refuses the call without one and records
     * it in `admin_audit` beside the operator's uid. This callable switches a person's job alerts --
     * their income -- on or off, so the audit row is meant to answer why, and an earlier version of
     * this wrapper could not send a reason at all because the contract had no field for it.
     */
    suspend fun setWorkerActivationStatus(userId: String, activate: Boolean, reason: String): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("setWorkerActivationStatus")
                .call(
                    CallableContracts.payload(
                        "setWorkerActivationStatus",
                        "userId" to userId,
                        "activate" to activate,
                        "reason" to reason
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["success"] == true && data["userId"] == userId && data["isActivated"] == activate
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            false
        }
    }

    /**
     * R10-P2-02/P2-07: the safety-desk queue.
     *
     * Admin-gated server-side (`getReportsQueue`). Rows carry the server-decided priority and the
     * response target; the client never computes either. An empty list is returned on failure — an
     * empty queue is indistinguishable from an unreadable one, so the console says "could not load"
     * from [fetchSafetyMetrics] being null, never from this returning nothing.
     */
    suspend fun getReportsQueue(status: String? = null): List<Map<String, Any>> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getReportsQueue")
                .call(CallableContracts.payload("getReportsQueue", "status" to status))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["reports"] as? List<Map<String, Any>> ?: emptyList()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getReportsQueue failed: ${CrashSafeReporting.message(e)}")
            emptyList()
        }
    }

    /**
     * R10-P2-02: record a triage decision on a report.
     *
     * Returns the server's own sentence, or a refusal sentence when the callable declines. Never
     * returns a generic success: the console shows exactly what the server said.
     */
    suspend fun resolveReport(
        reportId: String,
        status: String,
        outcome: String,
        notes: String = ""
    ): ReportResolutionOutcome {
        // A decision the server does not know is refused here: the operator is told nothing was sent,
        // rather than being shown a success for a write that never happened.
        if (!ReportCategories.isKnownDecision(status)) {
            return ReportResolutionOutcome.Rejected(
                "Unknown decision '" + status + "' — nothing was sent."
            )
        }
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("resolveReport")
                .call(
                    CallableContracts.payload(
                        "resolveReport",
                        "reportId" to reportId,
                        "status" to status,
                        // The server's field names: `outcome` is what an auditor reads, `notes` is
                        // the operator's own commentary.
                        "outcome" to outcome,
                        "notes" to notes
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            // The sentence is the server's; with no sentence nothing is claimed beyond the status.
            ReportResolutionOutcome.Recorded(
                data["message"] as? String
                    ?: ("Report is now " + ((data["status"] as? String) ?: status) + ".")
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "resolveReport failed: ${CrashSafeReporting.message(e)}")
            ReportResolutionOutcome.Rejected(
                e.message ?: "The report could not be updated."
            )
        }
    }

    /**
     * R10-P2-07: the trust-and-safety dashboard line — open reports, breached SLAs, oldest open.
     *
     * Null means "could not read", which the console renders as unknown rather than as a healthy
     * zero. A metrics surface that lies about an empty desk is worse than one that admits it failed.
     */
    suspend fun fetchSafetyMetrics(): String? {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getSafetyMetrics")
                .call(CallableContracts.payload("getSafetyMetrics"))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: return null
            data["summary"] as? String
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getSafetyMetrics failed: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * AUDIT-A-ARBITRATE: fetch the admin dispute queue.
     *
     * Invokes the `getDisputesQueue` Cloud Function, which is admin-gated via
     * `isAdmin(context)` → `checkAdminCaller(context)`. The Firebase `admin` custom
     * claim remains the authority; the client never supplies admin identity.
     *
     * [purposeRef] is required by the server, not decorative: the callable returns both parties'
     * statements and evidence references, so it refuses with `NO_PURPOSE` and writes a DENIED line to
     * the sensitive-read ledger when no reason is given. This parameter used to be missing, which made
     * every call fail -- see the note on the contract entry.
     */
    suspend fun getDisputesQueue(
        purposeRef: String,
        status: String? = null,
        reference: String? = null
    ): List<Map<String, Any>> {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("getDisputesQueue")
                .call(
                    CallableContracts.payload(
                        "getDisputesQueue",
                        "purposeRef" to purposeRef,
                        "status" to status,
                        "reference" to reference
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["disputes"] as? List<Map<String, Any>> ?: emptyList()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "getDisputesQueue failed: ${CrashSafeReporting.message(e)}")
            emptyList()
        }
    }

    /**
     * AUDIT-A-ARBITRATE: resolve/reject/escalate a dispute.
     *
     * Invokes the `resolveDispute` Cloud Function, which is admin-gated via
     * `isAdmin(context)` → `checkAdminCaller(context)`. Returns true when the server
     * reports success; false otherwise. The server remains the real authorizer.
     */
    /**
     * PAY-004: request the 50% materials advance from the server, which is the only thing that can
     * actually pay it.
     *
     * The resident's approval used to be simulated entirely on the device: `respondToMaterialAdvance`
     * wrote `materialAdvanceStatus = "DISBURSED"` to Room and posted a chat line saying the money had
     * reached the worker's MoMo wallet. Nothing had been paid, and the server callable that does pay --
     * `createMoMoMaterialAdvance`, which reads the worker's number from their own user document and
     * issues a real partial payout -- had no client caller at all.
     *
     * Only the job id is sent. The amount, the payee and the destination are server-derived, so this
     * wrapper cannot be used to redirect money by tampering with the request.
     *
     * Returns a typed server outcome rather than a bare Boolean: `DISBURSED` (money moved), `PENDING`
     * (accepted, wallet confirming), `FAILED` (explicit refusal), or `UNCONFIRMED` (ambiguous response;
     * do not retry until shared server state is refreshed). Amounts cross into the app as minor units only.
     */
    suspend fun createMaterialAdvance(jobId: String): MaterialAdvanceResult {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("createMoMoMaterialAdvance")
                .call(CallableContracts.payload("createMoMoMaterialAdvance", "jobId" to jobId))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()

            // The contract is the server's, read from `createMoMoMaterialAdvance` in
            // functions/src/index.ts -- not guessed. It returns
            //   { success: true, payoutRef, advanceAmount, receiptCaptureDeadlineMs, message }
            // and records the advance document as `status: "PENDING"`, because a MoMo payout is
            // initiated here and confirmed later. There is no "DISBURSED" in the success body.
            val succeeded = data["success"]
            val message = data["message"] as? String

            if (succeeded == false) {
                return MaterialAdvanceResult.Failed(
                    message ?: "The advance request was not accepted. Nothing was disbursed."
                )
            }
            if (succeeded != true) {
                return MaterialAdvanceResult.Unconfirmed(
                    "The payout response could not confirm whether the advance started. Refresh the server status before retrying."
                )
            }

            // The server contract still returns a major-unit amount. Convert once, exactly, at the
            // wire boundary; never substitute zero or round a missing/fractional/out-of-range value.
            val amountMinor = when (val rawAmount = data["advanceAmount"]) {
                is Long -> Money.toMinorUnitsExact(rawAmount)
                is Int -> Money.toMinorUnitsExact(rawAmount.toLong())
                is Short -> Money.toMinorUnitsExact(rawAmount.toLong())
                is Byte -> Money.toMinorUnitsExact(rawAmount.toLong())
                is Number -> Money.toMinorUnitsExact(rawAmount.toDouble())
                else -> null
            }?.takeIf { it in 1L..9_007_199_254_740_991L }
                ?: return MaterialAdvanceResult.Unconfirmed(
                    "The payout response did not include a safely verifiable amount. Refresh the server status before retrying."
                )

            MaterialAdvanceResult.Pending(
                amountMinor = amountMinor,
                message = message ?: "Material advance of ${Money.formatUgx(amountMinor)} is pending."
            )
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "createMaterialAdvance failed: ${CrashSafeReporting.message(e)}")
            // REM-059: a material advance is money moving to a worker before the job is paid. A
            // handled failure here is invisible to a crash reporter unless it is recorded, and this
            // is precisely the failure an operator needs a count of.
            CrashReporting.recordNonFatal(e)
            CrashReporting.breadcrumb(Breadcrumb.PAYOUT_FAILED)
            // A callable exception can arrive after the server committed an initiation. It is not
            // evidence that no payout started, so preserve local request state and require readback.
            MaterialAdvanceResult.Unconfirmed(
                "The advance response was lost. Check the server status before retrying; no local amount was changed."
            )
        }
    }

    /**
     * REM-027: an admin's dispute decision, including a refund.
     *
     * What this replaced: `return false` for any `REFUND_FULL`/`REFUND_PARTIAL` resolution, taken
     * before the callable was ever reached. The comment said "older servers may initiate a refund
     * after resolving the dispute; do not send it" -- but the effect was that an operator could not
     * record a refund decision at all, and the screen told them "Server may be unavailable", which
     * was a false diagnosis of a deliberate client-side block.
     *
     * The server is the right place for this gate and it has one: `resolveDispute` calls
     * `requireRefundsEnabled()` before touching a refund, and `performEscrowRefund` calls it again.
     * `REFUNDS_ENABLED` is `false` today, so an admin asking for a refund now gets the server's own
     * "Refunds are temporarily unavailable pending payment safety review" instead of a silent false.
     *
     * `resolveDispute` is admin-only server-side (`isAdmin(context)`), so this wrapper has never been
     * reachable by a resident; the guard was not protecting a user from themselves.
     */
    suspend fun resolveDispute(
        disputeId: String,
        resolution: String,
        resolutionType: String?,
        resolutionAmount: Double?,
        adminNotes: String?
    ): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("resolveDispute")
                .call(
                    CallableContracts.payload(
                        "resolveDispute",
                        "disputeId" to disputeId,
                        "resolution" to resolution,
                        "resolutionType" to resolutionType,
                        "resolutionAmount" to resolutionAmount,
                        "adminNotes" to adminNotes
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["success"] as? Boolean ?: false
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "resolveDispute failed: ${CrashSafeReporting.message(e)}")
            // REM-059: an operator's refund decision failing is a money failure, and it returns a
            // bare `false` to the screen -- so the only durable record of it is this record.
            CrashReporting.recordNonFatal(e)
            false
        }
    }

    /**
     * REM-121: appeal a dispute's resolution, or decide an appeal.
     *
     * The server has modelled appeals since `disputeWorkflow.ts` was written -- only a party may appeal, only
     * a decided dispute, only inside the window, and never reviewed by the person whose decision it is. Not
     * one of those rules was reachable, because no callable exposed them: a party who disagreed with a
     * resolution had no route to say so.
     *
     * One method with an [action] rather than two, matching the callable: `raise` submits a party's grounds,
     * `decide` records an administrator's outcome. A raise freezes settlement of the job (the server moves it
     * to ESCALATED), so the caller must treat a `false` here as "the money is still blocked", not as a no-op.
     */
    suspend fun appealDispute(
        disputeId: String,
        action: String = "raise",
        grounds: String? = null,
        outcome: String? = null,
        requestId: String = UUID.randomUUID().toString()
    ): Boolean {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("appealDispute")
                .call(
                    CallableContracts.payload(
                        "appealDispute",
                        "disputeId" to disputeId,
                        "action" to action,
                        "grounds" to grounds,
                        "outcome" to outcome,
                        "requestId" to requestId
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            data["success"] as? Boolean ?: false
        } catch (e: Exception) {
            CrashReporting.recordNonFatal(e)
            false
        }
    }

    /** Read only the signed-in party's appeal state and server-calculated eligibility. */
    suspend fun getMyDisputeAppealStatus(disputeId: String): Result<DisputeAppealSnapshot> = try {
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getMyDisputeAppealStatus")
            .call(CallableContracts.payload("getMyDisputeAppealStatus", "disputeId" to disputeId))
            .await()
        val data = result.data as? Map<*, *> ?: error("Appeal status response was unavailable.")
        val snapshot = parseDisputeAppealSnapshot(data) ?: error("Appeal status response was incomplete.")
        Result.success(snapshot)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        CrashReporting.recordNonFatal(error)
        Result.failure(error)
    }

    /** Read one bounded, authenticated party-scoped dispute page with its current server appeal state. */
    suspend fun getMyDisputePage(
        cursor: DisputePageCursor? = null,
        limit: Int = 25
    ): Result<PartyDisputePage> = try {
        require(limit in 1..50)
        val cursorPayload = cursor?.let { mapOf("disputeId" to it.disputeId) }
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getMyDisputePage")
            .call(CallableContracts.payload(
                "getMyDisputePage",
                "limit" to limit,
                "cursor" to cursorPayload
            ))
            .await()
        val data = result.data as? Map<*, *> ?: error("Dispute cases were unavailable.")
        if (data["success"] != true) error("Dispute cases were incomplete.")
        val rows = data["disputes"] as? List<*> ?: error("Dispute cases were malformed.")
        val parsedById = linkedMapOf<String, PartyDisputeRecord>()
        var malformedInResponse = 0
        rows.forEach { raw ->
            val record = parsePartyDisputeRecord(raw)
            if (record == null) {
                malformedInResponse++
            } else {
                parsedById.putIfAbsent(record.dispute.id, record)
            }
        }
        val hasMore = data["hasMore"] as? Boolean ?: error("Dispute page completion state was missing.")
        val nextCursor = when (val raw = data["nextCursor"]) {
            null -> null
            is Map<*, *> -> safeDisputeIdentifier(raw["disputeId"])?.let(::DisputePageCursor)
                ?: error("Dispute page cursor was malformed.")
            else -> error("Dispute page cursor was malformed.")
        }
        if (hasMore && nextCursor == null) error("Dispute page was incomplete without a continuation cursor.")
        val serverSkipped = (data["skippedMalformed"] as? Number)?.toInt()?.coerceIn(0, 10_000) ?: 0
        Result.success(PartyDisputePage(
            records = parsedById.values.toList(),
            hasMore = hasMore,
            nextCursor = nextCursor,
            skippedMalformed = (serverSkipped + malformedInResponse).coerceAtMost(10_000)
        ))
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        CrashReporting.recordNonFatal(error)
        Result.failure(error)
    }

    /** Read the authenticated user's bounded dispute list in one server call, including fresh appeal state. */
    suspend fun getMyDisputeAppealStatuses(): Result<Map<String, DisputeAppealSnapshot>> = try {
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getMyDisputeAppealStatuses")
            .call(CallableContracts.payload("getMyDisputeAppealStatuses"))
            .await()
        val data = result.data as? Map<*, *> ?: error("Dispute appeal states were unavailable.")
        val rows = data["states"] as? List<*> ?: error("Dispute appeal states were incomplete.")
        val states = rows.associate { raw ->
            val row = raw as? Map<*, *> ?: error("A dispute appeal state was malformed.")
            val disputeId = row["disputeId"] as? String ?: error("A dispute appeal id was missing.")
            val snapshot = parseDisputeAppealSnapshot(row) ?: error("A dispute appeal state was incomplete.")
            disputeId to snapshot
        }
        Result.success(states)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        CrashReporting.recordNonFatal(error)
        Result.failure(error)
    }

    /** Fetch one authenticated payer's receipt page. A missing result is an error, never an empty page. */
    suspend fun getMyPaymentReceiptHistory(
        limit: Int = 25,
        cursor: PaymentReceiptCursor? = null
    ): Result<PaymentReceiptPage> = try {
        val cursorMap = cursor?.let {
            mapOf("historyAtMillis" to it.historyAtMillis, "receiptId" to it.receiptId)
        }
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getMyPaymentReceiptHistory")
            .call(CallableContracts.payload(
                "getMyPaymentReceiptHistory",
                "limit" to limit,
                "cursor" to cursorMap
            ))
            .await()
        val data = result.data as? Map<*, *> ?: error("Receipt history response was unavailable.")
        val rawRows = data["receipts"] as? List<*> ?: error("Receipt history response was incomplete.")
        val parsedRows = rawRows.map { parsePaymentReceipt(it) ?: error("A receipt could not be verified.") }
        val rawCursor = data["nextCursor"] as? Map<*, *>
        val nextCursor = rawCursor?.let {
            val historyAt = safeReceiptAmount(it["historyAtMillis"]) ?: error("Receipt cursor was invalid.")
            val receiptId = it["receiptId"] as? String ?: error("Receipt cursor was invalid.")
            PaymentReceiptCursor(historyAt, receiptId)
        }
        val hasMore = data["hasMore"] as? Boolean ?: error("Receipt page state was unavailable.")
        if (hasMore != (nextCursor != null)) error("Receipt page cursor did not match its state.")
        Result.success(PaymentReceiptPage(parsedRows, hasMore, nextCursor))
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        CrashReporting.recordNonFatal(error)
        Result.failure(error)
    }

    /** Fetch one receipt through the payer-owned backend check, not a local transaction mirror. */
    suspend fun getMyPaymentReceipt(receiptId: String): Result<PaymentReceipt> = try {
        val result = FirebaseFunctions.getInstance()
            .getHttpsCallable("getMyPaymentReceipt")
            .call(CallableContracts.payload("getMyPaymentReceipt", "receiptId" to receiptId))
            .await()
        val receipt = parsePaymentReceipt(result.data) ?: error("Receipt details could not be verified.")
        if (receipt.receiptId != receiptId) error("Receipt details did not match the request.")
        Result.success(receipt)
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        CrashReporting.recordNonFatal(error)
        Result.failure(error)
    }

    /**
     * REM-027 (dispute filing): raise a dispute through the server, not by writing to Firestore.
     *
     * The direct write this replaces was validated by exactly one rule -- `reportedBy ==
     * request.auth.uid` -- so a modified client could file a dispute with an unknown category, a
     * one-word description, or against itself, and could leave `responseDeadline` unset so the
     * response window was decided after the fact. `disputeWorkflow.openDispute` has enforced all of
     * that correctly for a long time with no caller; `fileDispute` is the caller.
     *
     * The respondent is derived server-side from the job document. The client sends a job id, a
     * category and a sentence -- it does not get to name who it is disputing.
     *
     * Returns the dispute id and the deadline the server recorded, or a failure the caller can
     * render. An unconfirmed response may have committed; do not infer absence or automatically replay.
     */
    suspend fun fileDispute(jobId: String, category: String, description: String): DisputeFiledResult {
        val ownerUid = auth?.currentUser?.uid
            ?: return DisputeFiledResult.Failed("Sign in before filing a dispute.")
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("fileDispute")
                .call(
                    CallableContracts.payload(
                        "fileDispute",
                        "jobId" to jobId,
                        "category" to category,
                        "description" to description
                    )
                )
                .await()
            if (auth?.currentUser?.uid != ownerUid) {
                DisputeFiledResult.Failed(DisputeFilingReceipt.UNCONFIRMED)
            } else {
                DisputeFilingReceipt.fromPayload(result.data, jobId, ownerUid)
                    ?: DisputeFiledResult.Failed(DisputeFilingReceipt.UNCONFIRMED)
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "fileDispute failed: ${CrashSafeReporting.message(e)}")
            // The message, not the stack, is what a person can act on: the server's refusals are
            // written for a human ("a dispute description must say what happened"). A fixed
            // sentence is used only when there is nothing better to show.
            DisputeFiledResult.Failed(disputeRefusalMessage(e))
        }
    }

    /**
     * PHASE 2 / §9: ask the server where the assigned worker is.
     *
     * The question is "what may I be told", not "give me a position": the server reads the job, checks
     * that the caller is one of its two parties, checks that the worker is actually travelling or on
     * site, checks how old the last fix is, and answers with a sentence plus coordinates only when all
     * of that permits it. Nothing here decides any of that.
     */
    suspend fun getWorkerWhereabouts(jobId: String): Whereabouts {
        val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
        val result = functions
            .getHttpsCallable("getWorkerWhereabouts")
            .call(CallableContracts.payload("getWorkerWhereabouts", "jobId" to jobId))
            .await()
        @Suppress("UNCHECKED_CAST")
        val data = result.data as? Map<String, Any> ?: emptyMap()
        return Whereabouts(
            // A missing sentence is not a reason to show nothing: §9 requires that a person is told
            // something honest rather than left with a blank panel.
            text = data["text"] as? String ?: "Location not available",
            showsExact = data["showsExact"] as? Boolean ?: false,
            latitude = (data["latitude"] as? Number)?.toDouble(),
            longitude = (data["longitude"] as? Number)?.toDouble(),
        )
    }

    /**
     * PHASE 4 / §11: propose the terms of a job, or amend an existing version.
     *
     * `terms` is passed through as the seventeen fields §11 requires; the SERVER validates them (whole
     * UGX, ISO dates, no completion before start, every text field non-empty) and its refusal sentence
     * is surfaced verbatim, because it names the field that is missing.
     *
     * `priorVersion` non-null is what makes this an amendment. The server refuses a stale one -- a
     * caller who thinks version 3 is current when 4 exists -- rather than silently discarding the
     * newer version, so the caller must pass the version it actually read.
     */
    suspend fun proposeJobAgreement(
        jobId: String,
        terms: Map<String, Any>,
        priorVersion: Int? = null,
        reason: String? = null,
    ): AgreementProposalResult {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            // Through `payload()` rather than a hand-built map: the contract is what refuses a field
            // the server does not know (a typo like `priorVerion` would otherwise be silently dropped
            // by a callable that reads only what it recognises, and the caller would see version 1
            // again with no error).
            val result = functions
                .getHttpsCallable("proposeJobAgreement")
                .call(
                    CallableContracts.payload(
                        "proposeJobAgreement",
                        "jobId" to jobId,
                        "terms" to terms,
                        "priorVersion" to priorVersion,
                        "reason" to if (priorVersion != null) reason.orEmpty() else null
                    )
                )
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            val ref = data["agreementRef"] as? String
            val version = (data["version"] as? Number)?.toInt()
            if (ref.isNullOrBlank() || version == null) {
                AgreementProposalResult.Failed("The server did not return the agreement it recorded.")
            } else {
                AgreementProposalResult.Proposed(
                    agreementRef = ref,
                    version = version,
                    totalUgx = (data["totalUgx"] as? Number)?.toLong() ?: 0L,
                    amended = data["amended"] as? Boolean ?: false,
                    outstandingRoles = (data["outstanding"] as? List<*>)?.mapNotNull { it as? String } ?: emptyList(),
                )
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "proposeJobAgreement failed: ${CrashSafeReporting.message(e)}")
            AgreementProposalResult.Failed(callableRefusalMessage(e, "The terms could not be recorded. Nothing was saved."))
        }
    }

    /**
     * PHASE 4 / §11: accept one exact version of the agreement.
     *
     * The version is passed rather than implied: an acceptance belongs to the content hash it was
     * given, so accepting "the current version" after an amendment landed would sign text the person
     * never read. `binding` in the result is the only signal that the terms are now in force.
     */
    suspend fun acceptJobAgreement(jobId: String, version: Int): AgreementAcceptanceResult {
        return try {
            val functions = com.google.firebase.functions.FirebaseFunctions.getInstance()
            val result = functions
                .getHttpsCallable("acceptJobAgreement")
                .call(CallableContracts.payload("acceptJobAgreement", "jobId" to jobId, "version" to version))
                .await()
            @Suppress("UNCHECKED_CAST")
            val data = result.data as? Map<String, Any> ?: emptyMap()
            val ref = data["agreementRef"] as? String
            val acceptedVersion = (data["version"] as? Number)?.toInt()
            if (ref.isNullOrBlank() || acceptedVersion == null) {
                AgreementAcceptanceResult.Failed("The server did not confirm the acceptance.")
            } else {
                AgreementAcceptanceResult.Accepted(
                    agreementRef = ref,
                    version = acceptedVersion,
                    binding = data["binding"] as? Boolean ?: false,
                )
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.e("FirebaseService", "acceptJobAgreement failed: ${CrashSafeReporting.message(e)}")
            AgreementAcceptanceResult.Failed(callableRefusalMessage(e, "The acceptance could not be recorded."))
        }
    }

    /**
     * A callable's own refusal sentence, when it has one.
     *
     * `FirebaseFunctionsException.message` carries what the callable threw, and the agreement core
     * writes its refusals for a person -- "the amended terms are identical to the current version;
     * nothing to amend" tells somebody what to do, where "invalid argument" does not.
     */
    private fun callableRefusalMessage(e: Exception, fallback: String): String {
        val detail = (e as? com.google.firebase.functions.FirebaseFunctionsException)?.message
        return if (!detail.isNullOrBlank()) detail else fallback
    }

    /**
     * The server's own refusal sentence, when it has one.
     *
     * `FirebaseFunctionsException.message` carries what the callable threw. Showing it is the
     * difference between "Something went wrong" and "a dispute description must say what happened
     * (at least 20 characters)" -- and the second one tells the person what to fix.
     */
    private fun disputeRefusalMessage(e: Exception): String {
        val detail = (e as? com.google.firebase.functions.FirebaseFunctionsException)?.message
        val code = (e as? com.google.firebase.functions.FirebaseFunctionsException)?.code
        val refusedBeforeCommit = code in setOf(
            com.google.firebase.functions.FirebaseFunctionsException.Code.INVALID_ARGUMENT,
            com.google.firebase.functions.FirebaseFunctionsException.Code.UNAUTHENTICATED,
            com.google.firebase.functions.FirebaseFunctionsException.Code.PERMISSION_DENIED,
            com.google.firebase.functions.FirebaseFunctionsException.Code.NOT_FOUND,
            com.google.firebase.functions.FirebaseFunctionsException.Code.FAILED_PRECONDITION,
            com.google.firebase.functions.FirebaseFunctionsException.Code.ALREADY_EXISTS
        )
        return if (refusedBeforeCommit && !detail.isNullOrBlank()) detail else DisputeFilingReceipt.UNCONFIRMED
    }

    /** Collection initiation is disabled, including when connected to an older server. */
    suspend fun initiateMoMoCollection(
        jobId: String,
        amountUgx: Double? = null,
        phoneNumber: String? = null
    ): MoMoCollectionResult = MoMoCollectionResult(
        success = false, status = null, transactionRef = null, providerReferenceId = null,
        message = "Collections are unavailable pending payment safety review.",
        errorCode = "FAILED_PRECONDITION"
    )

    /** Old status handlers can mutate payment state. Do not contact them from the updated client. */
    suspend fun getMoMoCollectionStatus(transactionRef: String): MoMoCollectionStatusResult =
        MoMoCollectionStatusResult(
            status = "NEEDS_RECONCILIATION", transactionRef = transactionRef, escrowLocked = false,
            message = "Payment status needs reconciliation. Do not assume the outcome or retry payment.",
            errorCode = null
        )

    // ==================== AUTH-002/AUTH-006: Durable user identity record ====================

    /**
     * AUTH-002 / AUTH-006: Persist the minimum identity record needed to recognise an
     * EXISTING account on a later sign-in.
     *
     * Why this exists: the Room `user_profiles` row is device-local. Logout clears it unless
     * local wallet history requires the parent row to be preserved. Without a server-side record, a returning
     * Google (or phone) user looks brand new after logout, clearing app data, reinstalling,
     * or signing in on another device, so they get pushed back through onboarding.
     *
     * Written to `users/{uid}` — the authenticated owner may create/update their own
     * document (see `firestore.rules` MODULE 2). Worker KYC/activation is intentionally NOT
     * stored here: `worker_kyc` is the authoritative, admin-controlled source. The user document also
     * carries server-owned eligibility and legacy hold fields, so this identity mirror must merge its
     * declared fields rather than replace the entire document and erase a decision.
     */
    suspend fun saveUserIdentity(profile: UserProfileEntity): Boolean {
        val db = firestore ?: return false
        return try {
            db.collection("users").document(profile.id).set(
                mapOf(
                    "uid" to profile.id,
                    "phoneNumber" to profile.phoneNumber,
                    "fullName" to profile.fullName,
                    "district" to profile.district,
                    "initialRole" to profile.initialRole,
                    "currentActiveMode" to profile.currentActiveMode,
                    "isOnboardingCompleted" to profile.isOnboardingCompleted,
                    // REG-003 / REG-004: profile photo URL + optional backup contact fields.
                    "avatarUrl" to profile.avatarUrl,
                    "backupContactName" to profile.backupContactName,
                    "backupContactPhone" to profile.backupContactPhone,
                    "updatedAtTimestamp" to System.currentTimeMillis()
                ),
                com.google.firebase.firestore.SetOptions.merge()
            ).await()
            true
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Save user identity error: ${CrashSafeReporting.message(e)}")
            false
        }
    }

    /**
     * AUTH-006: Reads the durable identity record for [userId] (the Firebase UID).
     * Returns null when offline, unauthenticated, or when no record exists.
     */
    suspend fun fetchUserIdentity(userId: String): UserProfileEntity? {
        val db = firestore ?: return null
        return try {
            val doc = db.collection("users").document(userId).get().await()
            if (doc.exists()) doc.toUserProfileEntity() else null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Fetch user identity error: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * AUTH-006 fallback, retained but NON-AUTHORITATIVE after C2-1: this is a convenience lookup
     * for a returning user on a device where the Room profile is gone and the uid lookup missed.
     *
     * C2-1 WARNING: it must NEVER be used to decide who owns an account. A match only proves that
     * some stored record carries the same phone string — not that the caller controls that number
     * or that the record belongs to the authenticated Firebase UID. The authoritative identity is
     * always `FirebaseAuth.currentUser.uid` (see [getCurrentUser]); privileged state is only ever
     * granted to the uid that `worker_kyc/{uid}` was approved for.
     *
     * (Note: the tightened `users` read rule means this client query now returns null for
     * non-owners — deliberately. Never re-purpose it as an ownership gate.)
     */
    suspend fun fetchUserIdentityByPhone(phoneNumber: String): UserProfileEntity? {
        if (phoneNumber.isBlank()) return null
        val db = firestore ?: return null
        return try {
            val snapshot = db.collection("users")
                .whereEqualTo("phoneNumber", phoneNumber)
                .limit(1)
                .get()
                .await()
            snapshot.documents.firstOrNull()?.toUserProfileEntity()
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Fetch user identity by phone error: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /**
     * N6: the two admin-controlled privileges the worker dashboard requires, read from the server.
     *
     * `isWorkerAuthorized` requires `workerKycStatus == "APPROVED"` and `isWorkerActivated == true`,
     * and NEITHER had a writer anywhere in the app: `workerKycStatus` is only ever set to
     * `UNVERIFIED`/`NOT_APPLIED`/`SUBMITTED`, and no code set `isWorkerActivated` to true at all.
     * The two server-side sources already existed and were already being written by admin
     * callables -- `worker_kyc/{uid}.status` (by `reviewWorkerApplication`) and
     * `providers/{uid}.isActivated` (by `setWorkerActivationStatus`) -- but no client code ever
     * read them, so an approved, activated worker still failed two of the six dashboard gates.
     *
     * This READS the server's decision; it never invents one. Both fields default to the
     * fail-closed value, and a missing document, a missing field, a network error or an unexpected
     * type all leave the privilege NOT granted. `firestore.rules` permits the owner to read the
     * `worker_kyc` document (`isDocOwner`) and any authenticated user to read `providers`, so this
     * needs no rule change and cannot read anyone else's KYC.
     */
    /**
     * The worker's real reputation aggregate, or null when there is none.
     *
     * `worker_stats/{uid}` is written only by the `submitRating` callable and readable by any signed-in
     * user, so this is a direct document read rather than a callable. It holds `count`, `sum` and the
     * derived `average`, which is the number a profile should show.
     *
     * Why this exists: every provider card displayed `provider.rating`, which is SEED CATALOGUE DATA --
     * literals like 4.9 and 5.0 written into the demo providers. Those were shown to users as if they
     * were review averages. The real aggregate was computed on every rating, stored, and read by
     * nothing. Null is returned rather than 0 when there is no document, because "no reviews yet" and
     * "rated zero" are different things to show someone choosing a worker.
     */
    suspend fun fetchWorkerStats(userId: String): WorkerStats? {
        val db = firestore ?: return null
        if (userId.isBlank()) return null
        return try {
            val doc = db.collection("worker_stats").document(userId).get().await()
            if (!doc.exists()) return null
            // `getDouble` throws when the stored value is integral (Firestore stores 5.0 from a
            // whole-number average as a Long), so read the raw value and convert. A type surprise here
            // must not crash a provider card.
            val count = when (val c = doc.get("count")) {
                is Number -> c.toInt()
                else -> 0
            }
            if (count <= 0) return null
            val average = when (val a = doc.get("average")) {
                is Number -> a.toDouble()
                else -> return null
            }
            WorkerStats(average = average, count = count)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            // Fail to "unknown", never to a fabricated number: a card with no rating is honest, a card
            // showing seed data as a review average is not.
            Log.d("FirebaseService", "Fetch worker stats error: ${CrashSafeReporting.message(e)}")
            null
        }
    }

    /** Only the protected server record can report training completion. Network failure is unknown. */
    suspend fun fetchMyWorkerTrainingState(): WorkerTrainingServerState {
        val uid = auth?.currentUser?.uid ?: return WorkerTrainingServerState.UNCONFIRMED
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("getMyWorkerTrainingState")
                .call(CallableContracts.payload("getMyWorkerTrainingState")).await()
            if (auth?.currentUser?.uid != uid) WorkerTrainingServerState.UNCONFIRMED
            else WorkerTrainingServerState.fromPayload(result.data)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.w("FirebaseService", "Training status unconfirmed: ${e.javaClass.simpleName}")
            WorkerTrainingServerState.UNCONFIRMED
        }
    }

    suspend fun fetchMyWorkerTrainingStatus(): WorkerTrainingStatus = fetchMyWorkerTrainingState().status

    /** Submit only a review request. The server derives the UID; local module ticks are not sent. */
    suspend fun requestMyWorkerTrainingReview(): TrainingReviewRequestResult {
        val uid = auth?.currentUser?.uid
            ?: return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED)
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable("requestMyWorkerTrainingReview")
                .call(CallableContracts.payload("requestMyWorkerTrainingReview")).await()
            if (auth?.currentUser?.uid != uid) {
                return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_ACCOUNT_CHANGED)
            }
            val payload = result.data as? Map<*, *>
                ?: return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_SERVER)
            val state = WorkerTrainingServerState.fromPayload(payload)
            if (state.status == WorkerTrainingStatus.UNCONFIRMED ||
                state.reviewStatus == WorkerTrainingReviewStatus.UNCONFIRMED) {
                return TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_SERVER)
            }
            val outcome = when {
                payload["alreadyCompleted"] == true -> TrainingReviewRequestOutcome.ALREADY_COMPLETED
                payload["alreadyPending"] == true -> TrainingReviewRequestOutcome.ALREADY_PENDING
                state.reviewStatus == WorkerTrainingReviewStatus.PENDING_REVIEW -> TrainingReviewRequestOutcome.SUBMITTED
                else -> TrainingReviewRequestOutcome.FAILED_SERVER
            }
            TrainingReviewRequestResult(outcome, state)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: FirebaseFunctionsException) {
            Log.w("FirebaseService", "Training review request refused: ${e.code}")
            val outcome = when (e.code) {
                FirebaseFunctionsException.Code.UNAUTHENTICATED -> TrainingReviewRequestOutcome.FAILED_UNAUTHENTICATED
                FirebaseFunctionsException.Code.FAILED_PRECONDITION -> TrainingReviewRequestOutcome.FAILED_PREREQUISITE
                FirebaseFunctionsException.Code.UNAVAILABLE,
                FirebaseFunctionsException.Code.DEADLINE_EXCEEDED -> TrainingReviewRequestOutcome.FAILED_NETWORK
                else -> TrainingReviewRequestOutcome.FAILED_SERVER
            }
            TrainingReviewRequestResult(outcome)
        } catch (e: FirebaseNetworkException) {
            Log.w("FirebaseService", "Training review request network failure")
            TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_NETWORK)
        } catch (e: Exception) {
            Log.w("FirebaseService", "Training review request could not be confirmed: ${e.javaClass.simpleName}")
            TrainingReviewRequestResult(TrainingReviewRequestOutcome.FAILED_NETWORK)
        }
    }

    suspend fun fetchWorkerPrivileges(userId: String): WorkerPrivileges {
        // Fail closed when unauthenticated or offline: absence of evidence is not approval.
        val db = firestore ?: return WorkerPrivileges.NONE
        if (userId.isBlank() || auth?.currentUser?.uid != userId) return WorkerPrivileges.NONE

        var kycStatus = ""
        var kycRecordExists = false
        var kycStatusAvailable = false
        try {
            // Force a network read: Firestore's default source can serve a cached approval after a
            // later server-side rejection when the device is offline. Unknown must fail closed.
            val doc = db.collection("worker_kyc").document(userId)
                .get(com.google.firebase.firestore.Source.SERVER).await()
            kycStatusAvailable = true
            kycRecordExists = doc.exists()
            if (doc.exists()) kycStatus = workerKycStatusFromData(doc.data)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Fetch worker KYC status error: ${CrashSafeReporting.message(e)}")
        }

        var activated = false
        var activationStatusAvailable = false
        try {
            // Match the KYC read's server-only semantics so a cached activation cannot survive
            // an admin suspension when this client has no fresh server observation.
            val doc = db.collection("providers").document(userId)
                .get(com.google.firebase.firestore.Source.SERVER).await()
            activationStatusAvailable = true
            activated = if (doc.exists()) doc.getBoolean("isActivated") == true else false
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            Log.d("FirebaseService", "Fetch worker activation error: ${CrashSafeReporting.message(e)}")
        }

        val trainingState = fetchMyWorkerTrainingState()
        if (auth?.currentUser?.uid != userId) return WorkerPrivileges.NONE

        // Keep real review outcomes for the status screen instead of collapsing every non-approval
        // into UNVERIFIED. Unknown/malformed server vocabulary remains a closed, explicit state.
        val displayedKycStatus = when (kycStatus) {
            "APPROVED", "REJECTED", "CHANGES_REQUIRED", "SUSPENDED",
            "SUBMITTED", "UNDER_REVIEW", "PENDING_REVIEW" -> kycStatus
            "NOT_STARTED", "NOT_APPLIED", "UNVERIFIED" -> "UNVERIFIED"
            "" -> if (kycRecordExists) "UNKNOWN" else "UNVERIFIED"
            else -> "UNKNOWN"
        }
        return WorkerPrivileges(
            kycStatus = displayedKycStatus,
            isActivated = activated,
            trainingCompleted = trainingState.status == WorkerTrainingStatus.COMPLETED,
            kycStatusAvailable = kycStatusAvailable,
            activationStatusAvailable = activationStatusAvailable,
            trainingStatusAvailable = trainingState.status != WorkerTrainingStatus.UNCONFIRMED
        )
    }

    /**
     * The server's answer to "may this worker use the worker dashboard?".
     *
     * Separate server facts, including training. Cached local study completion is never a grant.
     * Read-availability flags let the UI distinguish a confirmed rejection/not-yet-approved state
     * from a status it could not fetch; they never affect server authorization.
     */
    data class WorkerPrivileges(
        val kycStatus: String,
        val isActivated: Boolean,
        val trainingCompleted: Boolean = false,
        val kycStatusAvailable: Boolean = false,
        val activationStatusAvailable: Boolean = false,
        val trainingStatusAvailable: Boolean = false
    ) {
        companion object {
            /** Nothing granted. The default for every unauthenticated, offline or unknown case. */
            val NONE = WorkerPrivileges(
                kycStatus = "UNVERIFIED",
                isActivated = false,
                trainingCompleted = false,
                kycStatusAvailable = false,
                activationStatusAvailable = false,
                trainingStatusAvailable = false
            )
        }
    }

    /**
     * R10-P2-06: the worker's reputation, as the server derived it.
     *
     * [average] is 1..5 and [count] is how many ratings it is an average of. Never constructed from
     * local rows: only `submitRating` writes `worker_stats`, and only that document may be shown as a
     * review average.
     */
    data class WorkerStats(val average: Double, val count: Int)

    /**
     * Maps a `users/{uid}` document to a local profile row.
     *
     * Worker privileges deliberately fail closed: `workerKycStatus` is reset to
     * "UNVERIFIED" and `isWorkerActivated`/`trainingCompleted` to false, mirroring the
     * established `restoreSession()` rule that a restored worker must re-verify before the
     * worker dashboard unlocks. Admin approval lives in `worker_kyc` and remains the gate.
     */
    private fun DocumentSnapshot.toUserProfileEntity(): UserProfileEntity? {
        val resolvedId = getString("uid") ?: id
        val role = getString("initialRole") ?: "CLIENT"
        return UserProfileEntity(
            id = resolvedId,
            phoneNumber = getString("phoneNumber").orEmpty(),
            fullName = getString("fullName").orEmpty(),
            district = getString("district").orEmpty(),
            initialRole = role,
            currentActiveMode = getString("currentActiveMode") ?: role,
            workerKycStatus = "UNVERIFIED",
            isWorkerActivated = false,
            trainingCompleted = false,
            isOnboardingCompleted = getBoolean("isOnboardingCompleted") ?: true,
            // REG-003 / REG-004: optional fields — older documents simply restore as unset.
            avatarUrl = getString("avatarUrl") ?: "",
            backupContactName = getString("backupContactName") ?: "",
            backupContactPhone = getString("backupContactPhone") ?: ""
        )
    }
}

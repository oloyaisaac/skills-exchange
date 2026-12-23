package com.example.data.db

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.Ignore
import androidx.room.PrimaryKey
import androidx.room.ColumnInfo
// JOB-012: Job Address Fields
data class JobAddress(
    var streetAddress: String = "",
    var apartmentSuite: String = "",
    var landmarkDirections: String = ""
)

// JOB-004: Job Status Enum with validated states
enum class JobStatus(val value: String) {
    DRAFT("DRAFT"),
    POSTED("POSTED"),
    QUOTING("QUOTING"),
    WORKER_SELECTED("WORKER_SELECTED"),
    ACCEPTED("ACCEPTED"),
    WORKER_EN_ROUTE("WORKER_EN_ROUTE"),
    ARRIVED("ARRIVED"),
    IN_PROGRESS("IN_PROGRESS"),
    COMPLETED("COMPLETED"),
    PAYMENT_RELEASED("PAYMENT_RELEASED"),
    CANCELLED("CANCELLED"),
    DISPUTED("DISPUTED"),
    EXPIRED("EXPIRED");

    companion object {
        fun fromValue(value: String): JobStatus? = entries.find { it.value == value }

        // JOB-004: Define valid state transitions
        private val validTransitions = mapOf(
            DRAFT to setOf(POSTED, CANCELLED),
            POSTED to setOf(QUOTING, CANCELLED, EXPIRED),
            QUOTING to setOf(WORKER_SELECTED, CANCELLED, EXPIRED),
            WORKER_SELECTED to setOf(ACCEPTED, CANCELLED),
            ACCEPTED to setOf(WORKER_EN_ROUTE, IN_PROGRESS, CANCELLED, DISPUTED),
            WORKER_EN_ROUTE to setOf(ARRIVED, CANCELLED, DISPUTED),
            ARRIVED to setOf(IN_PROGRESS, CANCELLED, DISPUTED),
            IN_PROGRESS to setOf(COMPLETED, CANCELLED, DISPUTED),
            COMPLETED to setOf(PAYMENT_RELEASED, DISPUTED),
            PAYMENT_RELEASED to setOf(DISPUTED),
            DISPUTED to setOf(COMPLETED, CANCELLED),
            CANCELLED to emptySet(),
            EXPIRED to emptySet()
        );

        fun canTransition(from: JobStatus, to: JobStatus): Boolean {
            return validTransitions[from]?.contains(to) == true;
        }

        fun isValidTransition(from: String, to: String): Boolean {
            var fromStatus = fromValue(from) ?: return false;
            var toStatus = fromValue(to) ?: return false;
            return canTransition(fromStatus, toStatus);
        }
    }
}

// DISP-001: Dispute Entity
enum class DisputeStatus(val value: String) {
    OPEN("OPEN"),
    UNDER_REVIEW("UNDER_REVIEW"),
    RESOLVED("RESOLVED"),
    REJECTED("REJECTED"),
    ESCALATED("ESCALATED");

    companion object {
        fun fromValue(value: String): DisputeStatus? = entries.find { it.value == value }
    }
}

enum class DisputeReason(val value: String) {
    QUALITY_ISSUE("QUALITY_ISSUE"),
    NO_SHOW("NO_SHOW"),
    INCOMPLETE_WORK("INCOMPLETE_WORK"),
    OVERCHARGING("OVERCHARGING"),
    MISREPRESENTATION("MISREPRESENTATION"),
    SAFETY_CONCERN("SAFETY_CONCERN"),
    // REM-027: two reasons the server has always had and the client could not express, so an
    // arbitrator could not be told "left half the wall unbuilt" as distinct from "built nothing", or
    // "broke the gate" as distinct from "the finish is poor". Both are addable without a Room
    // migration because `disputeReason` is stored as a String, and the selector renders `value` with
    // underscores replaced, so no UI string is needed either.
    PARTIAL_WORK("PARTIAL_WORK"),
    PROPERTY_DAMAGE("PROPERTY_DAMAGE"),
    OTHER("OTHER");

    companion object {
        fun fromValue(value: String): DisputeReason? = entries.find { it.value == value }
    }
}

/**
 * Typed legacy money value retained when the exact minor-unit conversion is not possible.
 *
 * The original SQLite storage class and value are evidence only, not an amount that may authorize
 * or settle money. The source fields in the v36 domain tables remain NULL until an authorized,
 * evidence-backed resolution exists. No automatic recovery path is provided by this entity.
 */
@Entity(
    tableName = "money_amount_recovery",
    primaryKeys = ["sourceTable", "sourceId", "fieldName"]
)
data class MoneyAmountRecoveryEntity(
    val sourceTable: String,
    val sourceId: String,
    val fieldName: String,
    val valueType: String,
    val originalReal: Double?,
    val originalInteger: Long?,
    val originalText: String?,
    val originalBlob: ByteArray?,
    val originalStatus: String?
)

/** Typed legacy resolution value retained when it cannot safely become minor units. */
@Entity(
    tableName = "dispute_amount_recovery",
    foreignKeys = [ForeignKey(
        entity = DisputeEntity::class,
        parentColumns = ["id"],
        childColumns = ["disputeId"],
        onDelete = ForeignKey.CASCADE
    )]
)
data class DisputeAmountRecoveryEntity(
    @PrimaryKey val disputeId: String,
    val valueType: String,
    val originalReal: Double?,
    val originalInteger: Long?,
    val originalText: String?,
    val originalBlob: ByteArray?
)

// RATE-001: Rating Entity
// NOTIF-001: Notification Entity
enum class NotificationType(val value: String) {
    NEW_QUOTE("NEW_QUOTE"),
    QUOTE_ACCEPTED("QUOTE_ACCEPTED"),
    JOB_ASSIGNED("JOB_ASSIGNED"),
    WORKER_ARRIVING("WORKER_ARRIVING"),
    JOB_STATUS_CHANGE("JOB_STATUS_CHANGE"),
    NEW_MESSAGE("NEW_MESSAGE"),
    PAYMENT_STATUS("PAYMENT_STATUS"),
    PAYMENT_RECEIPT("PAYMENT_RECEIPT"),
    VERIFICATION_DECISION("VERIFICATION_DECISION"),
    TRAINING_REQUIREMENT("TRAINING_REQUIREMENT"),
    DISPUTE_UPDATE("DISPUTE_UPDATE"),
    SOS_EVENT("SOS_EVENT"),
    ACCOUNT_SECURITY("ACCOUNT_SECURITY");

    companion object {
        fun fromValue(value: String): NotificationType? = entries.find { it.value == value }
    }
}

@Entity(tableName = "service_providers")
data class ServiceProviderEntity(
    @PrimaryKey val id: String,
    var name: String,
    var tagline: String,
    var category: String,
    var neighborhood: String,
    var residenceYears: Int,
    var hourlyRateMinor: Long?,
    var distanceMiles: Double,
    var rating: Double,
    var completedJobsCount: Int,
    var avgResponseTime: String,
    var isVerifiedResident: Boolean,
    var isBackgroundChecked: Boolean,
    var bio: String,
    var skillsCsv: String,
    var latitude: Double,
    var longitude: Double,
    var endorsementsCount: Int,
    // KYC & Verification Layer
    //
    // F-23.1: these three were demo-seed values sitting in the CONSTRUCTOR, the same defect N7 and
    // F-3.1 already removed from `UserProfileEntity` and `momoNumber` — and this copy outlived that
    // fix. All eight rows in `initialProviders` omit the field, so every seeded provider carried the
    // same stranger's national ID and the same stock photographs as their "verified" documents.
    //
    // `kycStatus = "APPROVED"` was the worst of the three. `SkillsExchangeViewModel` gates provider
    // discovery on exactly that value (`N3`), and `ProviderDetailSheet` renders "National ID
    // Verified (<number>)" from the other one — so the placeholder was not cosmetic: it certified
    // eight invented people as identity-verified, to any signed-in user, with a plausible NIN
    // printed next to the badge. The real status is `UNVERIFIED`; approval comes from `worker_kyc`
    // (`F-20.1`), never from a constructor default.
    //
    // Empty means "not provided", as everywhere else. Room does not record Kotlin defaults in the
    // exported schema (`34.json` shows `default: None` for all four columns), so this changes no
    // table and needs no migration.
    var nationalIdNumber: String = "",
    var idDocumentUrl: String = "",
    var selfieVerificationUrl: String = "",
    var kycStatus: String = "UNVERIFIED", // "UNVERIFIED", "PENDING_REVIEW", "APPROVED", "REJECTED"
    var isActivated: Boolean = false,
    // Mobile Money Wallet Schema
    // N7: no default number. A real-looking constant here meant every row created without an
    // explicit value carried the same stranger's MoMo number, and the payment sheet pre-fills from
    // it. Empty means "not provided", which the UI can ask about; a constant means "wrong".
    var momoNumber: String = "",
    var momoProvider: String = "MTN_MOMO", // "MTN_MOMO", "AIRTEL_MONEY"
    /**
     * Legacy REAL value, not proven synchronized with the ledger. Never authorize cashouts with it.
     *
     * F-23.1: defaulted to `185.0` — a demo balance. `UserProfileEntity`'s copy was fixed to zero
     * under F-3.1 and this one was missed, so every seeded provider still carried a balance that
     * reads as money on the one column the wallet screens treat as a balance. Zero is the only
     * honest default; the ledger (`getWallet`) is the authority.
     */
    var walletBalanceDisplayMinor: Long? = 0L
)

@Entity(
    tableName = "skill_endorsements",
    foreignKeys = [
        ForeignKey(
            entity = ServiceProviderEntity::class,
            parentColumns = ["id"],
            childColumns = ["providerId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["providerId"])]
)
data class SkillEndorsementEntity(
    @PrimaryKey val id: String,
    var providerId: String,
    var skillName: String,
    var endorsedByNeighborName: String,
    var neighborDistrict: String
)

@Entity(
    tableName = "job_posts",
    foreignKeys = [
        ForeignKey(
            entity = ServiceProviderEntity::class,
            parentColumns = ["id"],
            childColumns = ["assignedProviderId"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["assignedProviderId"]),
        Index(value = ["status"]),
        // C2-2 Fix #4 (F4): ownership lookups are by postedByUid, never by the display string.
        Index(value = ["postedByUid"])
    ]
)
@androidx.room.TypeConverters(TypeConverters::class)
data class JobPostEntity(
    @PrimaryKey val id: String,
    var title: String,
    /**
     * D-2026-11-24-2: the point the customer pinned for this job, or null when none was captured.
     *
     * Nullable and defaulted so every existing row and every seeded fixture keeps compiling. The
     * distinction that matters is null-versus-zero: (0, 0) is a real coordinate in the Gulf of Guinea,
     * and the dispatcher's `resolveCentre` accepts it, so a 0.0 default would dispatch real workers to
     * the wrong hemisphere rather than reporting NO_LOCATION.
     *
     * The matching engine has always read `jobs.latitude`/`jobs.longitude`; until now nothing in the
     * app ever wrote them, so every job created here resolved to NO_LOCATION and automatic dispatch
     * never ran. That failed quietly, because NO_LOCATION is also the correct answer for a job that
     * genuinely has no location.
     */
    var latitude: Double? = null,
    var longitude: Double? = null,
    var streetAddress: String = "",
    var apartmentSuite: String = "",
    var landmarkDirections: String = "",
    var photos: List<String> = emptyList(),
    var scheduledAt: Long = 0,
    var category: String,
    var description: String,
    /**
     * C2-2 Fix #4 (audit finding **F4**) — the AUTHORITATIVE, immutable owner identity of this
     * job. It is the `FirebaseAuth.currentUser.uid` of the account that created the job and is the
     * ONLY field that may be used for ownership/authorization ("is this my job?", cancel/edit/manage
     * rights). It is nullable purely for backwards compatibility with rows created before this
     * column existed: those jobs have an UNKNOWN owner and must never be attributed to anyone
     * (see MIGRATION_19_20, which deliberately stores NULL rather than guessing from
     * [postedByResident] or from the newest Room profile).
     *
     * New jobs created through [com.example.data.repository.SkillsExchangeRepository.addJobPost]
     * are guaranteed to carry a non-null, validated UID — creation fails closed otherwise.
     */
    var postedByUid: String? = null,
    /**
     * DISPLAY-ONLY presentation text, e.g. `"Robert K. (Sunnyside)"`. It is human-readable and is
     * NEVER an ownership or security key — the string is freely editable and is not an identity.
     * Do not compare it to a uid and do not gate any permission on it.
     */
    var postedByResident: String,
    var district: String,
    var budgetMinor: Long?,
    var urgency: String,
    var status: String, // Requested, Accepted, In Progress, Review, Completed
    var assignedProviderId: String?,
    var assignedProviderName: String?,
    /**
     * Canonical assigned-provider identity for authorization (H7 / AUDIT-A-SOS).
     *
     * The Firebase Auth UID of the account that is assigned to this job. This is the ONLY
     * field that may be compared against [FirebaseAuth.currentUser.uid] when deciding
     * "may this account raise an emergency SOS on / stand down this job's flag". It is set by
     * the assignment flow and is stable for the lifetime of the job; it is never derived
     * from the display text, the newest Room row, or a provider-catalog record id.
     *
     * [assignedProviderId] is the row-level foreign key into [ServiceProviderEntity] and is
     * left on the job only for catalog joins (logs, feed labels, analytics). It is
     * DISPLAY-ONLY and must NEVER be compared to a uid — a catalog id and an account uid are
     * different identity classes, and comparing them is the identity-semantics bug this field
     * exists to eliminate.
     */
    var assignedProviderUid: String? = null,
    // AUDIT-C-TRACKING: Real-time worker en-route location tracking
    var workerLatitude: Double? = null,
    var workerLongitude: Double? = null,
    var workerLocationUpdatedAt: Long = 0,
    var createdTimestamp: Long,
    var estimatedHours: Double,
    var materialsCostMinor: Long?,
    var safetyFeeMinor: Long?,
    // Enhanced Labor-Only & Escrow Engine Fields
    var materialsProvidedBy: String = "RESIDENT", // "RESIDENT" (Labor-Only), "PROVIDER" (Labor + Materials), "NONE_NEEDED"
    var laborHours: Double = 2.0,
    var laborRateMinor: Long? = 6_000L,
    var laborTotalMinor: Long? = 12_000L,
    var materialsSubtotalMinor: Long? = 0L,
    /**
     * D-2026-11-24-48: the CUSTOMER pays no platform fee, so the default is zero.
     *
     * This defaulted to 12.0 against a grandTotal of 132.0 -- a 10% customer surcharge built into every
     * row that did not name the field. Nothing in the app inserts a job without setting it, so it was
     * latent rather than live, but a default is a decision made on the caller's behalf: any future write
     * path, fixture or test factory that omitted it would store a surcharge the policy forbids, and
     * `momoCollection` would then refuse to collect on that job. The default now matches the policy.
     *
     * `grandTotal` defaults to the labour total it describes (120.0), not 132.0, for the same reason:
     * the stored total a customer is charged must equal labour + materials.
     */
    var platformFeeMinor: Long? = 0L,
    var grandTotalMinor: Long? = 12_000L,
    var materialReceiptsCsv: String = "",
    var beforePhotoUrl: String? = null,
    var afterPhotoUrl: String? = null,
    var emergencyAddonRequested: Boolean = false,
    var emergencyAddonAmountMinor: Long? = 0L,
    var emergencyAddonReason: String = "",
    var emergencyAddonReceiptUrl: String = "",
    var emergencyAddonStatus: String = "NONE", // "NONE", "PENDING", "APPROVED", "REJECTED"
    var paymentChannel: String = "MTN_MOMO", // "MTN_MOMO", "AIRTEL_MONEY", "CARD"
    // N7: empty, not a constant. See UserProfileEntity.momoNumber.
    var momoPhoneNumber: String = "",
    var escrowStatus: String = "QUOTE_PENDING", // "QUOTE_PENDING", "DEPOSIT_PROMPTED", "FUNDS_LOCKED_IN_ESCROW", "WORK_IN_PROGRESS", "PROOF_SUBMITTED", "RELEASED_TO_WORKER"
    // Real-World Operational Safeguards
    //
    // R04-P2-03: there is NO default PIN. A shared constant such as "4829" is a business/security
    // decision hidden in the schema: any row created without an explicit PIN would accept it at the
    // doorstep. The repository generates a random 4-digit PIN per job and
    // `verifyDoorstepPin` refuses an empty PIN, so a job that somehow lost its PIN cannot be
    // "verified" by typing nothing.
    var doorstepPin: String = "",
    var isDoorstepVerified: Boolean = false,
    var materialAdvanceRequested: Boolean = false,
    var materialAdvanceAmountMinor: Long? = 0L,
    var materialAdvanceReceiptUrl: String = "",
    var materialAdvanceStatus: String = "NONE", // "NONE", "REQUESTED", "DISBURSED"
    var isSosTriggered: Boolean = false,
    var calloutFeeMinor: Long? = 500L,
    var jobType: String = "ONE_TIME", // "ONE_TIME", "RECURRING"
    var recurringSchedule: String = "", // "DAILY", "WEEKLY", "BI_WEEKLY", "MONTHLY", "CUSTOM"
    var recurringStartDate: String = "",
    var recurringContractProposal: String = "", // JSON or description of negotiated terms
    var recurringNegotiatedRateMinor: Long? = 0L, // Worker's proposed rate for recurring contract
    var recurringProposalStatus: String = "NONE", // "NONE", "PENDING", "ACCEPTED", "REJECTED"
    /** Local mirror acknowledgement; old rows migrate as mirrored to avoid replaying stale snapshots. */
    @ColumnInfo(defaultValue = "1") var firestoreMirrored: Boolean = true
) {
    /** Any NULL here is an unconverted or absent legacy price; money-sensitive actions must refuse. */
    @get:Ignore
    val hasRepresentableMoneyFields: Boolean
        get() = listOf(
            budgetMinor, materialsCostMinor, safetyFeeMinor, laborRateMinor, laborTotalMinor,
            materialsSubtotalMinor, platformFeeMinor, grandTotalMinor, emergencyAddonAmountMinor,
            materialAdvanceAmountMinor, calloutFeeMinor, recurringNegotiatedRateMinor
        ).all { it != null }
}

/**
 * AUDIT-A-SOS: local record of an emergency SOS incident raised on a job.
 *
 * The SERVER owns the lifecycle: `acknowledgeSos` and `resolveSosIncident` check the caller's admin
 * claim, decide the transition and append the `admin_audit` line, and this row is written after one of
 * them accepts. Firestore (`sosIncidents`) is a best-effort mirror of both, consumed by the
 * admin-gated `getSosQueue` callable and by `getSafetyMetrics`.
 *
 * This used to say Room was the source of truth for the lifecycle. It was not a design choice that
 * got written down, it was what the code did: the desk wrote this table and never called the server,
 * so an incident acknowledged here stayed ACTIVE on the server and no audit line existed. A comment
 * cannot make Room authoritative over a decision it never asked the server to make.
 *
 * Status is one of ACTIVE / ACKNOWLEDGED / CLEARED only.
 */
@Entity(
    tableName = "sos_incidents",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["jobId"], unique = true),
        Index(value = ["status"]),
        Index(value = ["postedByUid"]),
        Index(value = ["assignedProviderId"])
    ]
)
data class SosIncidentEntity(
    @PrimaryKey val id: String, // "sos_$jobId"
    var jobId: String,
    var postedByUid: String,
    var assignedProviderId: String?,
    /**
     * Canonical assigned-provider identity for cross-device authorization (H7 / AUDIT-A-SOS).
     *
     * The Firebase Auth UID of the account that is assigned to the underlying job. It is the
     * value mirrored to `sosIncidents.assignedProviderUid` and compared against
     * `request.auth.uid` in the Firestore read rule. It is never derived from the display
     * text, the newest Room row, or the provider-catalog record id.
     */
    var assignedProviderUid: String? = null,
    var status: String = "ACTIVE", // ACTIVE / ACKNOWLEDGED / CLEARED
    var latitude: Double = 0.0,
    var longitude: Double = 0.0,
    var district: String = "",
    var raisedAt: Long = System.currentTimeMillis(),
    var acknowledgedAt: Long = 0,
    var clearedAt: Long = 0,
    var clearedBy: String? = null,
    var firestoreMirrored: Boolean = false
) {
    companion object {
        const val STATUS_ACTIVE = "ACTIVE"
        const val STATUS_ACKNOWLEDGED = "ACKNOWLEDGED"
        const val STATUS_CLEARED = "CLEARED"
    }
}

@Entity(
    tableName = "chat_messages",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["jobId"]), Index(value = ["senderId"])]
)
data class ChatMessageEntity(
    @PrimaryKey val id: String,
    var jobId: String,
    /**
     * C2-2 Fix #5 (audit finding **F5**) — the AUTHENTICATED author of this message, i.e.
     * `FirebaseAuth.currentUser.uid`. This is the only field that may be used to decide "did I
     * write this?" (edit/delete/moderation/notification attribution). It must never be compared
     * against [senderName], against a phone number or against any display string.
     *
     * Nullable for two honest reasons, both meaning "NOT authored by a known account":
     *  - rows written before this column existed (MIGRATION_20_21), and
     *  - system/notification rows, which genuinely have no human author.
     * A null here must never be treated as "mine".
     */
    var senderId: String? = null,
    /** DISPLAY-ONLY name shown in the chat bubble. Never an identity. */
    var senderName: String,
    var isFromUser: Boolean,
    var message: String,
    var timestampText: String,
    var isSystemNotification: Boolean
)

/**
 * KYC-001: Worker Identity & National ID data schema
 * Isolated table storing worker KYC metadata separate from public profile data.
 */
@Entity(
    tableName = "worker_kyc",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["userId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["userId"])]
)
data class WorkerKycEntity(
    @PrimaryKey val userId: String,
    var fullLegalName: String,
    var nationalIdNumber: String,
    var dateOfBirth: String,
    var gender: String,
    var idFrontStoragePath: String,
    var idBackStoragePath: String,
    var status: String = "NOT_STARTED",
    var submittedAt: Long = 0,
    var reviewedAt: Long = 0,
    var reviewFeedback: String = "",
    // --- REG-002: group photograph + guarantor verification state ---
    /**
     * Private Storage path of the single group photograph that must contain the worker
     * together with both guarantors. Client-writable locally only; the Firestore copy is
     * written by the guarantor-submission callable and read back for review.
     */
    var groupPhotoStoragePath: String = "",
    /**
     * Guarantor step state: NOT_STARTED | DRAFT | SUBMITTED | APPROVED | CHANGES_REQUIRED
     * | REJECTED. Admin-owned values are only ever applied from the synced
     * guarantor_submissions document, never from client input.
     */
    var guarantorStatus: String = "NOT_STARTED",
    var guarantorsSubmittedAt: Long = 0,
    var guarantorReviewFeedback: String = "",
    // KYC-006: Identity Document Validation
    var identityDocumentUri: String? = null,
    var identityDocumentIssuingAuthority: String? = null,
    var identityDocumentExpiry: Long? = null,
    var identityDocumentConsentGiven: Boolean = false,
    var identityDocumentConsentWithdrawn: Boolean = false,
    // KYC-007: Address Verification
    var addressDocumentUri: String? = null,
    var addressDocumentIssuingAuthority: String? = null,
    var addressDocumentExpiry: Long? = null,
    var addressDocumentUtilityBillDate: Long? = null,
    var addressDocumentConsentGiven: Boolean = false,
    var addressDocumentConsentWithdrawn: Boolean = false,
    // KYC-008: Income Proof
    var incomeDocumentUri: String? = null,
    var incomeDocumentType: String? = null,
    var incomeDocumentDate: Long? = null,
    var incomeDocumentConsentGiven: Boolean = false,
    var incomeDocumentConsentWithdrawn: Boolean = false,
    // KYC-009: Income Source Legitimacy
    var sourceDocumentUri: String? = null,
    var sourceDocumentType: String? = null,
    var sourceDocumentAuthenticityVerified: Boolean = false,
    var sourceDocumentConsentGiven: Boolean = false,
    var sourceDocumentConsentWithdrawn: Boolean = false,
    // KYC-010: Facial Recognition
    var faceMatchResult: Float? = null,
    var faceIdPhotoUri: String? = null,
    var faceMatchThreshold: Float = 0.7f,
    var faceRecognitionConsentGiven: Boolean = false,
    var faceRecognitionConsentWithdrawn: Boolean = false
)

/**
 * KYC-003: Two-Guarantor Data Model
 * KYC-003: Two-Guarantor Data Model
 * Each worker application must have exactly two distinct guarantors.
 */
@Entity(
    tableName = "guarantors",
    foreignKeys = [
        ForeignKey(
            entity = WorkerKycEntity::class,
            parentColumns = ["userId"],
            childColumns = ["workerKycId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["workerKycId"]), Index(value = ["phoneNumber"])]
)
data class GuarantorEntity(
    @PrimaryKey val id: String,
    var workerKycId: String,
    var fullName: String,
    var phoneNumber: String,
    var relationship: String,
    var district: String,
    var idFrontStoragePath: String,
    var idBackStoragePath: String,
    var createdAt: Long = System.currentTimeMillis(),
    // --- REG-002: guarantor verification requirements (KYC-003 is preserved above) ---
    /** Guarantor NIN as typed by the worker. Never written to logcat — scrub first. */
    var nationalIdNumber: String = "",
    /** Private Storage path of the guarantor's own photograph (never a signed URL). */
    var guarantorPhotoStoragePath: String = "",
    /** Private Storage path of the worker + this guarantor photograph. */
    var workerWithGuarantorPhotoStoragePath: String = "",
    /** Guarantor consent to being listed and to their data being processed. */
    var consentProvided: Boolean = false,
    /** Admin-set NIN check result. The client may only ever write "PENDING". */
    var ninVerificationStatus: String = "PENDING",
    var submittedAt: Long = 0,
    var updatedAt: Long = 0
)

/**
 * ROLE-001: Unified Account Identity Model
 * Single profile supporting both Client and Worker modes without duplicate accounts.
 */
@Entity(
    tableName = "user_profiles",
    indices = [Index(value = ["phoneNumber"], unique = true)]
)
data class UserProfileEntity(
    @PrimaryKey val id: String = "user_default_me",
    var phoneNumber: String = "",
    // F-3.1: a demo person's name and district were the defaults here, so an account that had not
    // finished onboarding presented as a real-looking identity. Empty is the honest value; the UI
    // already falls back to initials and prompts for the district.
    var fullName: String = "",
    var district: String = "",
    var initialRole: String = "CLIENT", // "CLIENT" or "WORKER"
    var currentActiveMode: String = "CLIENT", // "CLIENT" or "WORKER"
    var workerKycStatus: String = "NOT_APPLIED", // "NOT_APPLIED", "UNVERIFIED", "PENDING_REVIEW", "CHANGES_REQUIRED", "APPROVED", "REJECTED", "SUSPENDED"
    var isWorkerActivated: Boolean = false,
    var trainingCompleted: Boolean = false,
    // N7 follow-up (F-3.1): these were demo-seed values ("UG-8829104-B", "Electrical",
    // "Plumbing,Home Repair") sitting in the CONSTRUCTOR. Both paths that build a real profile --
    // `resolveAuthenticatedProfile` and `FirebaseService.toUserProfileEntity` -- omit them, so every
    // newly created or restored account silently inherited a stranger's national ID and a
    // prefabricated skill list. Nothing uploads `nationalIdNumber`, which is why this was never a
    // data breach; it is still wrong, and a pre-filled NIN is the kind of field a later feature
    // would trust. Empty means "not provided", exactly as N7 established for `momoNumber`.
    var nationalIdNumber: String = "",
    var primarySkill: String? = null,
    var additionalSkillsCsv: String = "",
    // REG-004: empty = no photo uploaded yet (UI falls back to initials).
    var avatarUrl: String = "",
    // REG-003: optional worker backup contact; empty strings = not set.
    var backupContactName: String = "",
    var backupContactPhone: String = "",
    // N7: no default number. A real-looking constant here meant every row created without an
    // explicit value carried the same stranger's MoMo number, and the payment sheet pre-fills from
    // it. Empty means "not provided", which the UI can ask about; a constant means "wrong".
    var momoNumber: String = "",
    var momoProvider: String = "MTN_MOMO",
    /**
     * Legacy REAL value, not proven synchronized with the ledger. Never authorize cashouts with it.
     *
     * F-3.1: the default was `185.0`, a demo balance that every new account inherited. It reads as
     * money and is not money, so it now starts at zero. The ledger (`getWallet`) is the only
     * authority for a balance and was always the only thing the cashout path consulted.
     */
    var walletBalanceDisplayMinor: Long? = 0L,
    var latitude: Double? = null,
    var longitude: Double? = null,
    var address: String? = null,
    var isOnboardingCompleted: Boolean = true,
    var createdAtTimestamp: Long = System.currentTimeMillis(),
    var updatedAtTimestamp: Long = System.currentTimeMillis()
)

/**
 * MARKET-002: Multi-Quote Bidding Entity
 * Stores worker quote proposals for open jobs.
 */
@Entity(
    tableName = "job_quotes",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = ServiceProviderEntity::class,
            parentColumns = ["id"],
            childColumns = ["workerId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["jobId"]), Index(value = ["workerId"])]
)
data class JobQuoteEntity(
    @PrimaryKey val id: String,
    var jobId: String,
    var workerId: String,
    var workerName: String,
    var proposedRateMinor: Long?,
    var proposedHours: Double,
    /** Null when a legacy original cannot be represented; never substitute a numeric placeholder. */
    var totalQuoteMinor: Long?,
    var notes: String = "",
    var status: String = "PENDING", // "PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"
    var submittedAt: Long = System.currentTimeMillis(),
    var respondedAt: Long = 0
)

/** Original v30 quote amount retained losslessly when it cannot be expressed in minor units. */
@Entity(
    tableName = "quote_amount_recovery",
    foreignKeys = [ForeignKey(
        entity = JobQuoteEntity::class,
        parentColumns = ["id"],
        childColumns = ["quoteId"],
        onDelete = ForeignKey.CASCADE
    )]
)
data class QuoteAmountRecoveryEntity(
    @PrimaryKey val quoteId: String,
    val valueType: String,
    val originalReal: Double?,
    val originalInteger: Long?,
    val originalText: String?,
    val originalBlob: ByteArray?,
    val originalStatus: String
)

/**
 * TRAIN-001: Worker Training Progress & Content Data Schema
 * Tracks 2-3 day training module completion separately from identity verification status.
 */
@Entity(
    tableName = "worker_training",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["userId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["userId"])]
)
data class WorkerTrainingEntity(
    @PrimaryKey val userId: String,
    var status: String = "NOT_STARTED", // "NOT_STARTED", "IN_PROGRESS", "COMPLETED"
    var completedModulesCsv: String = "",
    var startedAt: Long = 0,
    var completionTimestamp: Long = 0,
    var currentModuleIndex: Int = 0,
    var totalModules: Int = 3,
    var platformRulesCompleted: Boolean = false,
    var escrowGuidelinesCompleted: Boolean = false,
    var customerEtiquetteCompleted: Boolean = false,
    var safetyProtocolsCompleted: Boolean = false,
    var createdAt: Long = System.currentTimeMillis(),
    var updatedAt: Long = System.currentTimeMillis()
)

/**
 * OFF-001: Offline Action Queue Entity
 * Records write operations performed while offline for later sync.
 */
@Entity(tableName = "pending_actions")
data class PendingActionEntity(
    @PrimaryKey val id: String,
    var actionType: String, // "CREATE_JOB", "UPDATE_STATUS", "SEND_MESSAGE", "SUBMIT_QUOTE", etc.
    var payloadJson: String, // Serialized action data
    var createdAt: Long = System.currentTimeMillis(),
    var retryCount: Int = 0,
    var maxRetries: Int = 3,
    var status: String = "PENDING", // "PENDING", "SYNCING", "COMPLETED", "FAILED"
    /** Safe machine code only; never store exception messages, paths, URIs or photo URLs here. */
    var failureReason: String? = null
)

/** Private, per-photo durable upload journal for attachments selected while posting a job. */
@Entity(
    tableName = "job_photo_uploads",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["jobId", "ordinal"], unique = true),
        Index(value = ["jobId", "status"])
    ]
)
data class JobPhotoUploadEntity(
    @PrimaryKey val id: String,
    val jobId: String,
    val ordinal: Int,
    /** Device-local content URI only. Never mirrored to Firestore or written to logs. */
    var sourceUri: String,
    /** Stable random Storage object name reused across retries; Storage remains create-only. */
    val objectName: String,
    var status: String = "PENDING", // PENDING / UPLOADING / FAILED / UPLOADED
    var downloadUrl: String? = null,
    var objectPath: String? = null,
    var failureReason: String? = null,
    var createdAt: Long = System.currentTimeMillis()
)

// DISP-001: Dispute Entity
@Entity(
    tableName = "disputes",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["jobId"]), Index(value = ["status"])]
)
data class DisputeEntity(
    @PrimaryKey val id: String,
    var jobId: String,
    var reportedBy: String, // User ID who reported
    var reportedUserId: String, // User ID being reported (worker or client)
    var disputeReason: String, // DisputeReason value
    var description: String,
    var evidenceUrlsCsv: String = "", // Comma-separated evidence photo URLs
    var status: String = DisputeStatus.OPEN.value,
    var adminNotes: String = "",
    var resolutionType: String = "", // "REFUND_FULL", "REFUND_PARTIAL", "NO_ACTION", "WORKER_SUSPENDED"
    // Null means a legacy amount was retained separately and requires review.
    var resolutionAmountMinor: Long? = 0L,
    var createdAt: Long = System.currentTimeMillis(),
    var updatedAt: Long = System.currentTimeMillis(),
    var resolvedAt: Long = 0,
    var resolvedBy: String = ""
)

// RATE-001: Rating Entity
@Entity(
    tableName = "ratings",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["jobId"]), Index(value = ["toUserId"])]
)
data class RatingEntity(
    @PrimaryKey val id: String,
    var jobId: String,
    var fromUserId: String, // User who gave the rating
    var toUserId: String, // User who received the rating
    var rating: Int, // 1-5 stars
    var review: String = "",
    var isFromClient: Boolean = true, // true if from client to worker, false if worker to client
    var createdAt: Long = System.currentTimeMillis()
)

// NOTIF-001: Notification Entity
@Entity(
    tableName = "notifications",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["userId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["userId"]), Index(value = ["createdAt"])]
)
data class NotificationEntity(
    @PrimaryKey val id: String,
    var userId: String,
    var type: String, // NotificationType value
    var title: String,
    var body: String,
    var jobId: String = "",
    var isRead: Boolean = false,
    var createdAt: Long = System.currentTimeMillis()
)

// JOB-005: Job Status Audit Trail Entity
@Entity(
    tableName = "job_status_audit",
    foreignKeys = [
        ForeignKey(
            entity = JobPostEntity::class,
            parentColumns = ["id"],
            childColumns = ["jobId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["jobId"])]
)
data class JobStatusAuditEntity(
    @PrimaryKey val id: String,
    var jobId: String,
    var fromStatus: String,
    var toStatus: String,
    /**
     * C2-2 Fix #6 (audit finding **F6**) — the AUTHENTICATED actor who made the change, i.e.
     * `FirebaseAuth.currentUser.uid`. It is written by the repository, never by a caller, so it is
     * an attribution of record rather than an assertion.
     *
     * The column is NOT NULL and that is deliberate going forward: F6 fails closed rather than
     * writing `"system"`/`"unknown"`. Historical rows written before this fix may still contain
     * those legacy values — they are immutable historical data and are never rewritten to the
     * current user.
     */
    var changedBy: String, // authenticated Firebase uid of the actor
    var changedAt: Long = System.currentTimeMillis(),
    var reason: String = ""
)

// DISP-004: User/Worker Reporting Entity
@Entity(
    tableName = "reports",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["reportedBy"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["reportedUserId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["reportedBy"]), Index(value = ["reportedUserId"]), Index(value = ["status"])]
)
data class ReportEntity(
    @PrimaryKey val id: String,
    var reportedBy: String, // User ID who submitted the report
    var reportedUserId: String, // User ID being reported
    var reportedUserName: String, // Display name of reported user
    var reason: String, // Report reason
    var description: String = "",
    var evidenceUrlsCsv: String = "",
    var status: String = "PENDING", // "PENDING", "REVIEWED", "RESOLVED", "DISMISSED"
    var adminNotes: String = "",
    var createdAt: Long = System.currentTimeMillis(),
    var updatedAt: Long = System.currentTimeMillis(),
    var resolvedAt: Long = 0,
    var resolvedBy: String = ""
)

/** Accounts whose legacy local wallet requires authoritative reconciliation. */
@Entity(tableName = "wallet_quarantine", foreignKeys = [ForeignKey(
    entity = UserProfileEntity::class, parentColumns = ["id"], childColumns = ["workerId"],
    onDelete = ForeignKey.CASCADE
)])
data class WalletQuarantineEntity(@PrimaryKey val workerId: String, val reason: String)

/** Original legacy amount, typed and retained until a verified recovery process exists. */
@Entity(tableName = "wallet_amount_recovery", primaryKeys = ["sourceTable", "sourceId"],
    foreignKeys = [ForeignKey(entity = UserProfileEntity::class, parentColumns = ["id"],
        childColumns = ["workerId"], onDelete = ForeignKey.CASCADE)],
    indices = [Index(value = ["workerId"])])
data class WalletAmountRecoveryEntity(
    val sourceTable: String,
    val sourceId: String,
    val workerId: String,
    val valueType: String,
    val originalReal: Double?,
    val originalInteger: Long?,
    val originalText: String?,
    val originalBlob: ByteArray?
)

// AUDIT-W-CASHOUT: Wallet Ledger Entity
/**
 * One immutable entry in a worker's wallet audit trail. The AVAILABLE balance is always derived
 * from these rows — never from a mutable balance field — so every movement of money is traceable
 * and a worker can never inflate their balance by editing a number.
 *
 * `entryType` is one of CREDIT / DEBIT / RESERVE / RELEASE / ADJUSTMENT (see [LedgerEntryType] in
 * `WorkerCashoutSecurityCore.kt`). A cashout writes a RESERVE entry at request time and either a
 * RELEASE entry (cancel/fail — funds handed back) or a DEBIT entry (server-authoritative
 * disbursement — money actually left) when the withdrawal settles.
 */
@Entity(
    tableName = "wallet_ledger",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["workerId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["workerId"]), Index(value = ["withdrawalId"])]
)
data class WalletLedgerEntity(
    @PrimaryKey val id: String,
    /** The wallet owner's authenticated Firebase UID. This is the ONLY identity key. */
    var workerId: String,
    /** CREDIT / DEBIT / RESERVE / RELEASE / ADJUSTMENT. */
    var entryType: String,
    /**
     * R04-P2-04: always positive, in MINOR UNITS (1 UGX = 100). Stored as an exact integer so the
     * available balance is a sum of integers and cannot drift; the [entryType] determines whether
     * it raises or lowers available. Never store a `Double` here — see `com.example.util.Money`.
     */
    /** Null only when legacy conversion could not preserve an exact amount; such wallets fail closed. */
    var amountMinor: Long?,
    /** Set when this entry is part of a withdrawal's lifecycle (reserve/release/debit). */
    var withdrawalId: String? = null,
    var description: String = "",
    var createdAt: Long = System.currentTimeMillis()
)

// AUDIT-W-CASHOUT: Worker Withdrawal (Cashout) Entity
/**
 * A worker's request to withdraw available wallet funds to a mobile-money number.
 *
 * The lifecycle is an explicit state machine (see [WithdrawalStatus]): a worker may create a
 * PENDING request (which RESERVES the funds) and may CANCEL it while still PENDING; the terminal
 * COMPLETED / FAILED / REVERSED states are reachable ONLY from server/provider authority. A worker
 * can never mark their own withdrawal COMPLETED, and a terminal withdrawal can never be modified
 * again (no double-pay, no resurrection).
 *
 * `idempotencyKey` is the caller's retry token; a repeated press with the same key returns the
 * SAME row rather than creating a second reservation. It is scoped to this worker's rows only.
 */
@Entity(
    tableName = "wallet_withdrawals",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["workerId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["workerId"]), Index(value = ["idempotencyKey"])]
)
data class WalletWithdrawalEntity(
    @PrimaryKey val id: String,
    /** The wallet owner's authenticated Firebase UID — resolved internally, never trusted from UI. */
    var workerId: String,
    /** Null only when a legacy original cannot be represented; such withdrawals require reconciliation. */
    var amountMinor: Long?,
    /** Normalized mobile-money destination (digits only). NEVER proof of identity. */
    var destinationMomoNumber: String,
    /** PENDING / PROCESSING / COMPLETED / FAILED / CANCELLED / REVERSED. */
    var status: String,
    /** Caller-supplied retry token used to deduplicate the same intended operation. */
    var idempotencyKey: String,
    var createdAt: Long = System.currentTimeMillis(),
    var updatedAt: Long = System.currentTimeMillis()
)


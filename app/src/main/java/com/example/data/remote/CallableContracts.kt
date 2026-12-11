package com.example.data.remote

/**
 * R05-P2-06: one typed field of a callable request.
 *
 * A callable payload used to be an untyped `Map<String, Any>` built at each call site, so a renamed
 * or forgotten field only failed after a round trip — as a generic server error the user could not
 * act on. Every callable the app invokes is now described here, and [CallableContracts.payload]
 * refuses to send a request that does not match the description.
 */
enum class CallableValueType {
    STRING,
    NUMBER,
    BOOLEAN,
    MAP,
    LIST;

    /** True when [value] can be carried by a callable field of this type. */
    fun accepts(value: Any?): Boolean = when (this) {
        STRING -> value is String
        NUMBER -> value is Number
        BOOLEAN -> value is Boolean
        MAP -> value is Map<*, *>
        LIST -> value is List<*>
    }
}

/** Description of one callable: its function name plus required/optional typed fields. */
data class CallableContract(
    val name: String,
    val required: Map<String, CallableValueType> = emptyMap(),
    val optional: Map<String, CallableValueType> = emptyMap()
) {
    val allowedFields: Set<String> get() = required.keys + optional.keys
}

/** A request that cannot be sent as typed; carries the offending field, never the value. */
class CallableContractException(message: String) : IllegalArgumentException(message)

/**
 * The registry of every callable this app invokes, with the field types the server expects.
 *
 * Kept as data (not reflection) so a unit test can compare it against the `getHttpsCallable("...")`
 * call sites in the client and the `export const ...` handlers in `functions/src/index.ts`.
 */
object CallableContracts {

    val ALL: List<CallableContract> = listOf(
        // The SMS deep link the backend sends carries only an opaque reference, never a job id or
        // anything about the worker. This exchanges it for the job after authentication, which is what
        // makes a forwarded SMS harmless: possession of the link is not access to the posting.
        CallableContract(
            name = "resolveOpportunityLink",
            required = mapOf("reference" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "sendOtp",
            required = mapOf("phoneNumber" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "verifyOtp",
            required = mapOf(
                "phoneNumber" to CallableValueType.STRING,
                "code" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "registerPushToken",
            required = mapOf("token" to CallableValueType.STRING),
            optional = mapOf("platform" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "searchLocalPlaces",
            required = mapOf("query" to CallableValueType.STRING),
            optional = mapOf("district" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "transcribeVoiceJob",
            required = mapOf("audioBase64" to CallableValueType.STRING),
            optional = mapOf("mimeType" to CallableValueType.STRING)
        ),
        // REVIEW-MOD: reviews are moderated on the server. Reporting is open to any signed-in user; the
        // decision is admin-only and must come from somebody who is not a party to the job.
        CallableContract(
            name = "reportReview",
            required = mapOf(
                "reviewId" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING
            ),
            optional = mapOf("evidenceRef" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "decideReviewReport",
            required = mapOf(
                "reportId" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING,
                "rationale" to CallableValueType.STRING
            )
        ),
        // INCIDENT-01: a safety report is filed on the server, because the server is what applies the
        // severity policy and creates the account freeze the policy requires. `evidenceRefs` is a LIST
        // of storage references, not URLs: the callable never dereferences them.
        CallableContract(
            name = "reportIncident",
            required = mapOf(
                "type" to CallableValueType.STRING,
                "severity" to CallableValueType.STRING,
                "narrative" to CallableValueType.STRING
            ),
            optional = mapOf(
                "subjectUid" to CallableValueType.STRING,
                "jobId" to CallableValueType.STRING,
                "evidenceRefs" to CallableValueType.LIST
            )
        ),
        // Requirement 48: the appeal a frozen account can now make, and the decision on it.
        //
        // Both were unreachable before this: `enforcement.ts` modelled appeals from the start, and
        // `reportIncident` writes `appealable: true`, but no screen and no callable ever opened a route. The
        // statement is optional because a person may want to appeal the moment they are frozen; the
        // rationale is required and long, because an outcome with no reason is not reviewable by the person
        // it is about.
        CallableContract(
            name = "appealSafetyDecision",
            required = mapOf(
                "enforcementRef" to CallableValueType.STRING
            ),
            optional = mapOf(
                "statement" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "decideSafetyAppeal",
            required = mapOf(
                "appealRef" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING,
                "rationale" to CallableValueType.STRING
            ),
            optional = mapOf()
        ),
        // AUDIT-A-SOS / REM-038: the two admin desk actions are SERVER decisions. They write the
        // append-only `admin_audit` line and the incident's lifecycle state, and the caller's admin
        // claim is checked there. The desk used to reach neither: it wrote its own Room row and told
        // the operator it had worked, so an incident acknowledged on this device was still ACTIVE on
        // the server, was still in `getSosQueue`, and had no audit line at all.
        CallableContract(
            name = "acknowledgeSos",
            required = mapOf("sosIncidentId" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "resolveSosIncident",
            required = mapOf("sosIncidentId" to CallableValueType.STRING)
        ),
        // REM-027: cancellation is a server decision, so it goes through a typed contract like every
        // other callable. The server refuses a caller who is neither the job's owner nor its assigned
        // worker, and it refuses a second cancellation of the same job.
        CallableContract(
            name = "cancelJob",
            required = mapOf("jobId" to CallableValueType.STRING),
            optional = mapOf("reason" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "releaseEscrowToWorker",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "workerId" to CallableValueType.STRING
            ),
            optional = mapOf("provider" to CallableValueType.STRING)
        ),
        // T49: price revisions. A worker proposes, the RESIDENT decides -- the approval is what makes a
        // change billable, so these are the two callables that move an invoice's total.
        // T43: bug reporting. `submitBugReport` carries a diagnostics bag the SERVER filters against an
        // allowlist, so the contract types it as an object rather than enumerating fields -- enumerating
        // them here would imply the client decides what is collected, and it does not.
        CallableContract(
            name = "submitBugReport",
            required = mapOf(
                "category" to CallableValueType.STRING,
                "title" to CallableValueType.STRING,
                "description" to CallableValueType.STRING
            ),
            optional = mapOf("diagnostics" to CallableValueType.MAP)
        ),
        // T44: suggested improvements. A separate callable from `submitBugReport` because it is a separate
        // collection with its own lifecycle -- a suggestion has no triage SLA and nothing was ever working,
        // so filing it as a defect would make every idea look like a missed fix deadline.
        CallableContract(
            name = "submitSuggestion",
            required = mapOf(
                "title" to CallableValueType.STRING,
                "description" to CallableValueType.STRING
            ),
            optional = mapOf(
                "area" to CallableValueType.STRING,
                "diagnostics" to CallableValueType.MAP
            )
        ),
        // T7: account recovery. The only callable reachable while SIGNED OUT, because a locked-out person
        // by definition cannot sign in.
        CallableContract(
            name = "requestAccountRecovery",
            required = mapOf(
                "kind" to CallableValueType.STRING,
                "claimedNumber" to CallableValueType.STRING
            ),
            optional = mapOf("note" to CallableValueType.STRING)
        ),
        // T46/T47: flags and maintenance, for RENDERING only. Every write re-decides on the server, so a
        // client that ignored this response and called the write directly would still be refused.
        CallableContract(
            name = "getOperationalStatus",
        ),
        CallableContract(
            name = "proposeRevision",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING,
                "amountDelta" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "decideRevision",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "revisionId" to CallableValueType.STRING,
                "decision" to CallableValueType.STRING
            )
        ),
        // T49: the invoice is a VIEW, never a file. `issueInvoice` is deliberately absent: issuing is a
        // server-side state change reached through the job screen, and there is no download to offer.
        CallableContract(
            name = "getJobInvoiceView",
            required = mapOf("jobId" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "getMonthlyEarningsStatement",
            optional = mapOf("period" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "revokeMyTokens",
            optional = mapOf("reason" to CallableValueType.STRING)
        ),
        // R06-P2-01: account deletion is a server-side purge; the client only supplies the job ids
        // it believes it posted and the server verifies each one before deleting.
        CallableContract(
            name = "deleteMyAccount",
            optional = mapOf("jobIds" to CallableValueType.LIST)
        ),
        // R07-P2-01: the doorstep PIN is registered and verified server-side.
        CallableContract(
            name = "setDoorstepPin",
            required = mapOf("jobId" to CallableValueType.STRING, "pin" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "verifyDoorstepPin",
            required = mapOf("jobId" to CallableValueType.STRING, "pin" to CallableValueType.STRING)
        ),
        // MATCH-003: availability is a server decision. A client write could set `lastLocationAt`
        // itself, which is the freshness check, so these four are callables by design.
        CallableContract(
            name = "setWorkerAvailability",
            required = mapOf("available" to CallableValueType.BOOLEAN)
        ),
        CallableContract(
            name = "publishWorkerLocation",
            required = mapOf(
                "latitude" to CallableValueType.NUMBER,
                "longitude" to CallableValueType.NUMBER
            ),
            optional = mapOf(
                "accuracyMeters" to CallableValueType.NUMBER,
                "deviceReportedAt" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "reportWorkerLocationFailure",
            required = mapOf("failure" to CallableValueType.STRING)
        ),
        CallableContract(name = "getWorkerAvailability"),
        // MATCH-008: the worker identity is NEVER a field here -- it comes from the auth context.
        // A contract that accepted a workerUid would invite a client to name its own winner.
        CallableContract(
            name = "acceptDispatch",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "attemptNumber" to CallableValueType.NUMBER
            )
        ),
        // MATCH-011: a contacted worker says no. Same payload shape as acceptDispatch -- identity
        // comes from auth, so there is deliberately no workerUid field for a caller to name itself.
        CallableContract(
            name = "declineDispatch",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "attemptNumber" to CallableValueType.NUMBER
            )
        ),
        // R06-P2-04: drop this device's push token before sign-out.
        CallableContract(
            name = "clearMyPushTokens",
            optional = mapOf("token" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "recordConsent",
            required = mapOf(
                "version" to CallableValueType.STRING,
                "grants" to CallableValueType.MAP
            )
        ),
        // R10-P2-04: guarantor records are written by the server, which is the only actor that can see
        // every account's guarantors and therefore detect duplicates and self-guaranteeing.
        CallableContract(
            name = "submitGuarantorVerification",
            required = mapOf(
                "guarantors" to CallableValueType.LIST,
                "consentVersion" to CallableValueType.STRING
            ),
            optional = mapOf("groupPhotoStoragePath" to CallableValueType.STRING)
        ),
        // R10-P2-02: reports reach an operator, with a server-computed priority and SLA.
        CallableContract(
            name = "fileReport",
            required = mapOf(
                "subjectUid" to CallableValueType.STRING,
                "category" to CallableValueType.STRING,
                "details" to CallableValueType.STRING
            ),
            optional = mapOf(
                "subjectName" to CallableValueType.STRING,
                "jobId" to CallableValueType.STRING
            )
        ),
        // R10-P2-06: one rating per job per direction, decided server-side.
        CallableContract(
            name = "submitRating",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "subjectUid" to CallableValueType.STRING,
                "stars" to CallableValueType.NUMBER
            ),
            optional = mapOf("review" to CallableValueType.STRING)
        ),
        // R10-P2-03: the sentence the app shows about an emergency alert comes from the server.
        CallableContract(
            name = "getSosDispatchStatus",
            required = mapOf("incidentId" to CallableValueType.STRING)
        ),
        // Requirement 50: the export answers a VERIFIED access request, so the request id is required.
        // Before this it took no argument at all, which is the shape of a button rather than a control.
        CallableContract(
            name = "exportMyData",
            required = mapOf("requestId" to CallableValueType.STRING)
        ),
        // Requirement 38: referral foundation. No reward amounts are configured, and nothing here pays.
        CallableContract(name = "getMyReferralCode"),
        CallableContract(
            name = "acceptReferral",
            required = mapOf("code" to CallableValueType.STRING)
        ),
        CallableContract(name = "getMyReferrals"),
        // Requirement 37: saved workers. The worker is never told, so there is no counterpart callable.
        CallableContract(
            name = "toggleSavedWorker",
            required = mapOf("providerId" to CallableValueType.STRING),
            optional = mapOf("save" to CallableValueType.BOOLEAN)
        ),
        CallableContract(name = "getSavedWorkers"),
        // Requirement 50: ask for a copy, then read or cancel your own request.
        CallableContract(
            name = "requestDataAccess",
            required = mapOf("reason" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "getMyDataAccessRequest",
            required = mapOf("requestId" to CallableValueType.STRING),
            optional = mapOf("action" to CallableValueType.STRING)
        ),
        // Operator side. `privacy.request.read` finally gates a callable.
        CallableContract(
            name = "decideDataAccessRequest",
            required = mapOf(
                "requestId" to CallableValueType.STRING,
                "action" to CallableValueType.STRING
            ),
            optional = mapOf(
                "method" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING
            )
        ),
        // R09-P2-02: the third-party guarantor grant. `confirmed` must be true — the server refuses
        // anything else — and the count is validated against the policy maximum server-side.
        CallableContract(
            name = "recordGuarantorConsent",
            required = mapOf(
                "version" to CallableValueType.STRING,
                "guarantorCount" to CallableValueType.NUMBER,
                "confirmed" to CallableValueType.BOOLEAN
            )
        ),
        // R09: withdrawal of consent is recorded, and needs a fresh sign-in (server-enforced).
        CallableContract(
            name = "withdrawConsent",
            required = mapOf("version" to CallableValueType.STRING),
            optional = mapOf("reason" to CallableValueType.STRING)
        ),
        // REM-098: stopping ONE optional purpose without revoking the whole consent. Separate from
        // `withdrawConsent` because that one ends the lawful basis for the service, and a person who
        // wants no marketing must not have to give up their access to get it.
        CallableContract(
            name = "withdrawOptionalConsent",
            required = mapOf(
                "version" to CallableValueType.STRING,
                "purpose" to CallableValueType.STRING
            )
        ),
        CallableContract(name = "getAdminAccess"),
        // R10: operator surfaces for reports and the trust & safety numbers.
        CallableContract(
            name = "getReportsQueue",
            optional = mapOf("status" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "resolveReport",
            required = mapOf(
                "reportId" to CallableValueType.STRING,
                "status" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING
            ),
            optional = mapOf("notes" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "getSafetyMetrics",
            optional = mapOf("windowDays" to CallableValueType.NUMBER)
        ),
        CallableContract(name = "getPendingVerificationQueue"),
        CallableContract(
            name = "reviewWorkerApplication",
            required = mapOf(
                "userId" to CallableValueType.STRING,
                "decision" to CallableValueType.STRING
            ),
            optional = mapOf("feedback" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "setWorkerActivationStatus",
            required = mapOf(
                "userId" to CallableValueType.STRING,
                "activate" to CallableValueType.BOOLEAN
            )
        ),
        CallableContract(
            name = "getDisputesQueue",
            optional = mapOf("status" to CallableValueType.STRING)
        ),
        // PAY-004: the 50% parts advance is a REAL payout (`createMoMoMaterialAdvance` issues it
        // through the PAY-003 trust boundary), and until this entry existed the client could not call
        // it at all -- `payload()` throws for an unregistered name, and nothing called it. The resident
        // approval instead wrote "DISBURSED" into Room, so the sheet told the worker their money had
        // been sent when no payout had been made.
        //
        // The caller supplies ONLY the job id. R08-P2-03: the materials budget, the worker and the
        // payout number are all read server-side from the job and user documents, so a tampered client
        // cannot choose the amount or the recipient. `provider` is the wallet channel label, not a
        // number.
        CallableContract(
            name = "createMoMoMaterialAdvance",
            required = mapOf("jobId" to CallableValueType.STRING),
            optional = mapOf("provider" to CallableValueType.STRING)
        ),
        // REM-027: filing is the counterpart to resolving. The server derives the respondent from the
        // job document and validates the category against `disputeWorkflow.DISPUTE_CATEGORIES`,
        // rejecting an unknown one -- so `category` is typed as a string here but is not free text.
        // PHASE 4 / §11. `terms` is a map with seventeen required string/number fields the SERVER
        // validates, so it is typed as a map here rather than flattened: the contract's job is the
        // shape of the envelope, and duplicating seventeen field types would be a second copy of
        // `AgreementTerms` to keep in step.
        // PHASE 2 / §9. One required field; the server decides what may be revealed, so there is
        // nothing else to send and no way to ask for coordinates directly.
        CallableContract(
            name = "getWorkerWhereabouts",
            required = mapOf("jobId" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "proposeJobAgreement",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "terms" to CallableValueType.MAP
            ),
            optional = mapOf(
                "priorVersion" to CallableValueType.NUMBER,
                "reason" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "acceptJobAgreement",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "version" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "fileDispute",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "category" to CallableValueType.STRING,
                "description" to CallableValueType.STRING
            )
        ),
        CallableContract(
            // REM-121: the appeal half of the dispute lifecycle. `action` selects "raise" (a party action,
            // ungated) or "decide" (an administrator, gated on dispute.decide). Declared here so a payload
            // the server would reject cannot be sent: before this contract existed the shape was unstated
            // and nothing on the client could tell whether a call was even well formed.
            name = "appealDispute",
            required = mapOf(
                "disputeId" to CallableValueType.STRING
            ),
            optional = mapOf(
                "action" to CallableValueType.STRING,
                "grounds" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "resolveDispute",
            required = mapOf(
                "disputeId" to CallableValueType.STRING,
                "resolution" to CallableValueType.STRING
            ),
            optional = mapOf(
                "resolutionType" to CallableValueType.STRING,
                "resolutionAmount" to CallableValueType.NUMBER,
                "adminNotes" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "createMoMoCollection",
            required = mapOf("jobId" to CallableValueType.STRING),
            optional = mapOf(
                "amountUgx" to CallableValueType.NUMBER,
                "phoneNumber" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "getMoMoCollectionStatus",
            required = mapOf("transactionRef" to CallableValueType.STRING)
        ),
        // R08-P2-02: the wallet balance lives on the server. The client reads it through this
        // callable instead of trusting a local ledger, and every cashout is decided server-side.
        CallableContract(name = "getWallet"),
        CallableContract(
            name = "requestWalletCashout",
            required = mapOf(
                "amountUgx" to CallableValueType.NUMBER,
                "requestId" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "cancelWalletCashout",
            optional = mapOf(
                "requestId" to CallableValueType.STRING,
                "withdrawalId" to CallableValueType.STRING
            )
        ),
        // R08-P2-07: refund status is provider-verified server-side, never inferred locally.
        CallableContract(
            name = "getRefundStatus",
            required = mapOf("refundRef" to CallableValueType.STRING)
        ),
        // Same payload as `getRefundStatus` and deliberately a different callable: this one only
        // reads the stored document. `getRefundStatus` refreshes, which can settle a refund through
        // `applyRefundEffect` -- fine for an operator, wrong for a screen that polls.
        CallableContract(
            name = "readRefundStatus",
            required = mapOf("refundRef" to CallableValueType.STRING)
        )
    )

    private val byName: Map<String, CallableContract> = ALL.associateBy { it.name }

    fun contractFor(name: String): CallableContract =
        byName[name] ?: throw CallableContractException(
            "No typed contract is registered for callable '$name'. Add it to CallableContracts.ALL."
        )

    /**
     * Validates [fields] against the contract for [name] and returns the wire payload.
     *
     * Null values are dropped (a null is "not supplied"), so an optional field can be passed as
     * `null` without polluting the request. Missing required fields, unknown fields and wrongly
     * typed values all throw [CallableContractException] *before* the network call.
     */
    fun payload(name: String, vararg fields: Pair<String, Any?>): Map<String, Any> {
        val contract = contractFor(name)
        val supplied = fields
            .filter { (_, value) -> value != null }
            .toMap()

        val unknown = supplied.keys - contract.allowedFields
        if (unknown.isNotEmpty()) {
            throw CallableContractException(
                "Callable '$name' does not accept field(s): ${unknown.sorted().joinToString(", ")}"
            )
        }

        val missing = contract.required.keys - supplied.keys
        if (missing.isNotEmpty()) {
            throw CallableContractException(
                "Callable '$name' requires field(s): ${missing.sorted().joinToString(", ")}"
            )
        }

        val misTyped = supplied.filter { (field, value) ->
            val expected = contract.required[field] ?: contract.optional[field]
            expected != null && !expected.accepts(value)
        }.keys
        if (misTyped.isNotEmpty()) {
            throw CallableContractException(
                "Callable '$name' received the wrong type for: ${misTyped.sorted().joinToString(", ")}"
            )
        }

        val result = LinkedHashMap<String, Any>()
        supplied.forEach { (field, value) -> if (value != null) result[field] = value }
        return result
    }
}

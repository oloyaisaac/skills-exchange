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

/** Owner-only server snapshot. null service result means unconfirmed, never an absent application. */
data class KycSubmissionSnapshot(val exists: Boolean, val status: String?, val revision: String?)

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
        CallableContract(name = "getSmsMessagingOverview"),
        CallableContract(name = "raiseSosIncident", required = mapOf(
            "sessionUid" to CallableValueType.STRING, "incidentId" to CallableValueType.STRING,
            "jobId" to CallableValueType.STRING, "latitude" to CallableValueType.NUMBER,
            "longitude" to CallableValueType.NUMBER, "originMode" to CallableValueType.STRING,
            "expectedStatus" to CallableValueType.STRING)),
        CallableContract(name = "updateMySmsPreference", required = mapOf("sessionUid" to CallableValueType.STRING), optional = mapOf("enabled" to CallableValueType.BOOLEAN)),
        CallableContract(name = "recordOpportunityViewed", required = mapOf("jobId" to CallableValueType.STRING, "attemptNumber" to CallableValueType.NUMBER)),
        CallableContract(
            name = "submitQuote",
            required = mapOf("jobId" to CallableValueType.STRING, "proposedRate" to CallableValueType.NUMBER,
                "proposedHours" to CallableValueType.NUMBER, "notes" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "respondToQuote",
            required = mapOf("jobId" to CallableValueType.STRING, "quoteId" to CallableValueType.STRING,
                "accept" to CallableValueType.BOOLEAN, "shownTerms" to CallableValueType.MAP)
        ),
        CallableContract(name = "getQuoteState", optional = mapOf("jobId" to CallableValueType.STRING)),
        CallableContract(name = "getMyWorkerTrainingState"),
        CallableContract(name = "requestMyWorkerTrainingReview"),
        CallableContract(name = "getMyKycSubmissionState"),
        CallableContract(
            name = "resubmitWorkerKyc",
            required = mapOf(
                "photos" to CallableValueType.LIST,
                "dateOfBirth" to CallableValueType.STRING,
                "adultConfirmed" to CallableValueType.BOOLEAN,
                "expectedRevision" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "submitWorkerKyc",
            required = mapOf(
                "photos" to CallableValueType.LIST,
                "dateOfBirth" to CallableValueType.STRING,
                "adultConfirmed" to CallableValueType.BOOLEAN
            )
        ),
        // The SMS deep link the backend sends carries only an opaque reference, never a job id or
        // anything about the worker. This exchanges it for the job after authentication, which is what
        // makes a forwarded SMS harmless: possession of the link is not access to the posting.
        CallableContract(
            name = "resolveOpportunityLink",
            required = mapOf("reference" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "sendOtp",
            required = mapOf("phoneNumber" to CallableValueType.STRING),
            optional = mapOf("purpose" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "verifyOtp",
            required = mapOf(
                "phoneNumber" to CallableValueType.STRING,
                "code" to CallableValueType.STRING
            ),
            optional = mapOf("purpose" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "registerPushToken",
            required = mapOf("token" to CallableValueType.STRING),
            optional = mapOf("platform" to CallableValueType.STRING, "notificationsAllowed" to CallableValueType.BOOLEAN)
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
        // GAP-013: the provider a review is about posts one response. Subject-only and
        // one-per-review are enforced by the server in a transaction; the contract only bounds shape.
        CallableContract(
            name = "respondToReview",
            required = mapOf(
                "reviewId" to CallableValueType.STRING,
                "response" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "decideReviewReport",
            required = mapOf(
                "reportId" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING,
                "rationale" to CallableValueType.STRING
            )
        ),
        // INCIDENT-01: a safety report is filed on the server. The server applies severity and only
        // freezes a named account after verifying the reporter/subject job relationship. `evidenceRefs`
        // are storage references, not URLs; the callable never dereferences them.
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
        // Requirement 48: a subject discovers their own enforcement references and appeal outcomes from
        // an authenticated, UID-scoped callable rather than having to guess or obtain an internal id.
        CallableContract(name = "getMySafetyRestrictions"),
        // Requirement 48: the appeal a restricted account can make. The enforcement reference is discovered
        // through `getMySafetyRestrictions`; the server still verifies that the caller is the subject. The
        // statement is optional because a person may appeal immediately; the decision rationale is required
        // and long, because an outcome with no reason is not reviewable by the person it is about.
        CallableContract(
            name = "appealSafetyDecision",
            required = mapOf(
                "enforcementRef" to CallableValueType.STRING
            ),
            optional = mapOf(
                "statement" to CallableValueType.STRING
            )
        ),
        // The queue that makes `decideSafetyAppeal` reachable. Without it an operator needed an appeal
        // reference from outside the system, so the decision function existed and nobody could find work
        // for it. Takes no fields: the caller's capability decides what they see.
        CallableContract(name = "getSafetyAppealQueue"),
        // Requirement 50: the mirror image of the appeal queue, for the same reason. `decideDataAccessRequest`
        // takes a requestId and nothing produced one, so a statutory thirty-day deadline was being met from
        // memory. No fields: the operator's capability selects the rows, and each row is projected for them.
        CallableContract(name = "getDataAccessQueue"),
        // Requirement 49: announcements. The read takes no fields -- audience membership is resolved from the
        // server's own records, because a phone that could say "I am a worker" could opt into notices that
        // were not addressed to it.
        CallableContract(name = "getAnnouncements"),
        CallableContract(
            name = "acknowledgeAnnouncement",
            required = mapOf("announcementId" to CallableValueType.STRING)
        ),
        // The operator half. Publishing carries the whole draft so the server can validate it in one place;
        // the client's checks are a courtesy, and the server's are the control.
        CallableContract(
            name = "publishAnnouncement",
            required = mapOf(
                "title" to CallableValueType.STRING,
                "body" to CallableValueType.STRING,
                "priority" to CallableValueType.STRING,
                "audience" to CallableValueType.STRING,
                "startsAt" to CallableValueType.NUMBER,
                "endsAt" to CallableValueType.NUMBER
            ),
            optional = mapOf("district" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "withdrawAnnouncement",
            required = mapOf(
                "announcementId" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING
            )
        ),
        CallableContract(name = "listAnnouncementHistory"),
        // Item C: the maintenance switch. `expectedEndAt` is an absolute instant, computed from the
        // operator's "ends in N hours" at the moment of entering, so a long-open form cannot declare a
        // window that is already over.
        CallableContract(
            name = "enterMaintenanceMode",
            required = mapOf(
                "capability" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING,
                "expectedEndAt" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "exitMaintenanceMode",
            required = mapOf("windowId" to CallableValueType.STRING)
        ),
        CallableContract(name = "getMaintenanceStatus"),
        // Requirement 39: completion evidence, recorded server-side. `storagePath` is the Storage OBJECT
        // PATH, not a download URL -- the server binds the photo to its job and slot by prefix, which a URL
        // cannot express.
        CallableContract(
            name = "fileCompletionEvidence",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "slot" to CallableValueType.STRING,
                "storagePath" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "getJobEvidence",
            required = mapOf("jobId" to CallableValueType.STRING)
        ),
        // Requirement 40: the worker's record, including completions and attributed cancellations. The
        // client used to read `worker_stats` directly, which holds a rating aggregate and nothing else.
        CallableContract(
            name = "getWorkerPerformance",
            required = mapOf("workerUid" to CallableValueType.STRING)
        ),
        // T18/T19: a bounded, authenticated public directory. Per-field provenance and privacy metadata
        // are produced server-side; the client never reads location-bearing provider or private KYC docs.
        CallableContract(
            name = "getPublicProviderDirectory",
            optional = mapOf(
                "afterUid" to CallableValueType.STRING,
                "limit" to CallableValueType.NUMBER,
                "originLatitude" to CallableValueType.NUMBER,
                "originLongitude" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "getPublicProviderProfile",
            required = mapOf("providerUid" to CallableValueType.STRING),
            optional = mapOf(
                "originLatitude" to CallableValueType.NUMBER,
                "originLongitude" to CallableValueType.NUMBER
            )
        ),
        CallableContract(
            name = "publishMyPublicProviderProfile",
            required = mapOf(
                "displayName" to CallableValueType.STRING,
                "category" to CallableValueType.STRING,
                "tagline" to CallableValueType.STRING,
                "bio" to CallableValueType.STRING,
                "serviceArea" to CallableValueType.LIST,
                "services" to CallableValueType.LIST,
                "showApproximateDistance" to CallableValueType.BOOLEAN,
                "showApproximateMapLocation" to CallableValueType.BOOLEAN,
                "photoStoragePath" to CallableValueType.STRING,
                "publishPhoto" to CallableValueType.BOOLEAN,
                "published" to CallableValueType.BOOLEAN
            )
        ),
        CallableContract(name = "getMyPublicProviderProfile"),
        CallableContract(name = "createPublicProviderServiceRequest", required = mapOf(
            "providerUid" to CallableValueType.STRING,
            "serviceId" to CallableValueType.STRING,
            "message" to CallableValueType.STRING
        )),
        CallableContract(name = "getMyPublicProviderServiceRequests"),
        CallableContract(name = "respondPublicProviderServiceRequest", required = mapOf(
            "requestId" to CallableValueType.STRING,
            "status" to CallableValueType.STRING
        )),
        CallableContract(name = "startPublicProviderContact", required = mapOf(
            "message" to CallableValueType.STRING
        ), optional = mapOf(
            "providerUid" to CallableValueType.STRING,
            "serviceRequestId" to CallableValueType.STRING
        )),
        CallableContract(name = "sendPublicProviderContactMessage", required = mapOf(
            "threadId" to CallableValueType.STRING,
            "message" to CallableValueType.STRING
        )),
        CallableContract(name = "getMyPublicProviderContactThreads"),
        CallableContract(
            name = "decideSafetyAppeal",
            required = mapOf(
                "appealRef" to CallableValueType.STRING,
                "outcome" to CallableValueType.STRING,
                "rationale" to CallableValueType.STRING
            ),
            optional = mapOf()
        ),
        // REM-082 / AUDIT-A-SOS: the desk's precise-location queue is a sensitive read. The server
        // requires a purpose reference and records the result in the sensitive-read ledger; an empty
        // response is not a valid substitute for a failed or malformed call.
        CallableContract(
            name = "getSosQueue",
            required = mapOf("purposeRef" to CallableValueType.STRING),
            optional = mapOf("status" to CallableValueType.STRING)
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
            optional = mapOf(
                "provider" to CallableValueType.STRING,
                // Requirement 39: why the resident is releasing without complete completion photos.
                // Only sent when they choose to; the server records it on the job, so the exception is
                // visible afterwards rather than silently permitted by a missing check.
                "evidenceOverrideReason" to CallableValueType.STRING
            )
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
        // REM-132: ordinary support tickets have their own owner-only thread and a separate operator queue.
        CallableContract(name = "createSupportTicket", required = mapOf(
            "requestId" to CallableValueType.STRING,
            "subject" to CallableValueType.STRING,
            "description" to CallableValueType.STRING
        )),
        CallableContract(name = "getMySupportTickets"),
        CallableContract(name = "getMySupportTicket", required = mapOf("reference" to CallableValueType.STRING)),
        CallableContract(name = "replyToSupportTicket", required = mapOf(
            "reference" to CallableValueType.STRING,
            "requestId" to CallableValueType.STRING,
            "message" to CallableValueType.STRING
        )),
        CallableContract(name = "getSupportTicketQueue"),
        CallableContract(name = "getSupportTicketDetails", required = mapOf("reference" to CallableValueType.STRING)),
        CallableContract(name = "updateSupportTicket", required = mapOf(
            "reference" to CallableValueType.STRING,
            "requestId" to CallableValueType.STRING,
            "action" to CallableValueType.STRING
        ), optional = mapOf(
            "status" to CallableValueType.STRING,
            "message" to CallableValueType.STRING
        )),
        // Scenario 3: worker incapacitation during a job.
        //
        // These are registered even though `getIncapacityReport` and `getIncapacityQueue` are read-only,
        // because a contract is what stops a typo in a callable name becoming a silent no-op at runtime.
        //
        // THE CONTRACT IS DELIBERATELY NARROW -- `jobId` and `note`, nothing else. An earlier draft also
        // declared `reporterRole` and `preset`. Both were WRONG in the specific way this file exists to
        // prevent: the server DERIVES the reporter's role from the job document and never reads a field the
        // client could set, because a client that names its own role is a client choosing its own authority.
        // Declaring it here would have told every future reader that the client decides, and would have sent
        // a field the server silently discards. `preset` was a vocabulary I invented; the server has none.
        //
        // The note is REQUIRED by the server (at least five characters, and it says so in the refusal), so it
        // is required here too. A contract that permitted an empty note would pass validation on the client
        // and fail at the server, which is a worse experience than telling the person up front.
        CallableContract(
            name = "reportWorkerIncapacity",
            required = mapOf(
                "jobId" to CallableValueType.STRING,
                "note" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "withdrawIncapacityReport",
            required = mapOf("reportId" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "getIncapacityReport",
            required = mapOf("reportId" to CallableValueType.STRING)
        ),
        // `status` only. An earlier draft also declared `limit`; the callable reads `status` and coerces a
        // page size itself, so a client-supplied `limit` would have been a field nothing honours -- the same
        // defect as `preset` above, one line further down.
        CallableContract(
            name = "getIncapacityQueue",
            optional = mapOf("status" to CallableValueType.STRING)
        ),
        // Scenario 8: impersonation. The contact read takes no arguments; the number check takes the number
        // the user typed and NOTHING ELSE -- in particular not the configured number, so the client cannot
        // "check" a number against a value it supplied itself.
        CallableContract(name = "getSupportContact", required = emptyMap()),
        CallableContract(
            name = "checkSupportNumber",
            required = mapOf("claimedNumber" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "reportSupportImpersonation",
            optional = mapOf(
                "lostMoney" to CallableValueType.BOOLEAN,
                "sharedPin" to CallableValueType.BOOLEAN,
                "sharedCode" to CallableValueType.BOOLEAN,
                "attackerContact" to CallableValueType.STRING,
                "note" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "getImpersonationQueue",
            optional = mapOf("status" to CallableValueType.STRING)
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
        // D-2026-11-24-3: only the server may record a job owner's explicit dispatch opt-in.
        CallableContract(
            name = "setJobDispatchEnabled",
            required = mapOf("jobId" to CallableValueType.STRING, "enabled" to CallableValueType.BOOLEAN)
        ),
        CallableContract(
            name = "verifyDoorstepPin",
            required = mapOf("jobId" to CallableValueType.STRING, "pin" to CallableValueType.STRING)
        ),
        // MATCH-003/REM-125: availability and finite pauses are server decisions. A client write
        // could forge freshness or an unbounded pause, so these controls are callable-only.
        CallableContract(
            name = "setWorkerAvailability",
            required = mapOf("available" to CallableValueType.BOOLEAN)
        ),
        CallableContract(
            name = "setWorkerTemporaryUnavailability",
            required = mapOf("durationMs" to CallableValueType.NUMBER)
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
                "jobId" to CallableValueType.STRING,
                // REM-128: a report may be ABOUT A MESSAGE. Without this the contract's payload()
                // throws on the field and no screen could ever send it -- the server would accept a
                // report about a message that the client had no declared way to file.
                "message" to CallableValueType.MAP
            )
        ),
        // GAP-007: blocking a person, and undoing it. Both are callables because a client that could
        // write `blocked_users` directly could also delete its own record -- and a block the blocked
        // party can clear is not a block. Recorded here so `payload()` stops a malformed call before
        // the round trip; until now neither name appeared in this file, so no screen could call one.
        CallableContract(
            name = "blockUser",
            required = mapOf(
                "blockedUid" to CallableValueType.STRING,
                "reason" to CallableValueType.STRING
            ),
            optional = mapOf("note" to CallableValueType.STRING)
        ),
        CallableContract(
            name = "unblockUser",
            required = mapOf("blockedUid" to CallableValueType.STRING)
        ),
        // GAP-010. The worker submits a reference; `trade` decides which licence it becomes, and the
        // server refuses a trade that is not regulated rather than storing a review nobody will do.
        CallableContract(
            name = "submitTradeLicence",
            required = mapOf(
                "trade" to CallableValueType.STRING,
                "reference" to CallableValueType.STRING
            )
        ),
        // GAP-008 AC2. The affirmation is an explicit boolean; the server refuses anything else rather
        // than coercing it, because this is the record that says the person was asked and answered.
        CallableContract(
            name = "confirmAgeEligibility",
            required = mapOf("adultConfirmed" to CallableValueType.BOOLEAN)
        ),
        // GAP-010. The reviewer's worklist. `limit` is optional and the server clamps it, so a
        // caller cannot ask for the whole collection by passing a huge number.
        CallableContract(
            name = "getTradeLicenceQueue",
            optional = mapOf("limit" to CallableValueType.NUMBER)
        ),
        // GAP-010. `expiresAt` is the authority's expiry in epoch millis, 0 meaning "does not
        // expire". It is a NUMBER rather than a string because the quote rule compares it against
        // `request.time.toMillis()`, and a string would fail that comparison silently.
        CallableContract(
            name = "reviewTradeLicence",
            required = mapOf(
                "workerUid" to CallableValueType.STRING,
                "trade" to CallableValueType.STRING,
                "status" to CallableValueType.STRING
            ),
            optional = mapOf(
                "note" to CallableValueType.STRING,
                "expiresAt" to CallableValueType.NUMBER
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
            optional = mapOf(
                "review" to CallableValueType.STRING,
                "sharePublicly" to CallableValueType.BOOLEAN
            )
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
        // INT-012: rectification as a request. The server reads the current value itself and
        // validates the field against its allowlist, so the contract carries no currentValue.
        CallableContract(
            name = "requestDataCorrection",
            required = mapOf(
                "field" to CallableValueType.STRING,
                "requestedValue" to CallableValueType.STRING,
                "explanation" to CallableValueType.STRING
            )
        ),
        CallableContract(
            name = "withdrawDataCorrection",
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
            optional = mapOf("action" to CallableValueType.STRING, "deliveryRef" to CallableValueType.STRING)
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
        // `reason` is REQUIRED. This callable is the gate on a worker's job alerts -- their income --
        // and the audit row it writes is meant to answer why. It read `data?.reason` while this contract
        // declared no such field, so `payload()` dropped the operator's explanation and every
        // WORKER_ACTIVATE / WORKER_SUSPEND row was recorded with no reason at all. Declaring it here and
        // requiring it on the server is what closes that: the server refuses (invalid-argument) rather
        // than recording a decision whose justification is a hole. The minimum length is also enforced
        // on both sides, so "x" is refused before it leaves the device.
        CallableContract(
            name = "setWorkerActivationStatus",
            required = mapOf(
                "userId" to CallableValueType.STRING,
                "activate" to CallableValueType.BOOLEAN,
                "reason" to CallableValueType.STRING
            )
        ),
        // `purposeRef` is REQUIRED by the server: it refuses with `NO_PURPOSE` and writes a DENIED line
        // to the sensitive-read ledger when none is supplied. That gate exists because this callable
        // returns both parties' statements and evidence references, and "just browsing" must leave a mark.
        //
        // It was declared `optional = { status }` and nothing else, so `payload()` threw away the purpose
        // and the server refused EVERY call. The admin dispute screen was unreachable in the shipped app:
        // `loadDisputesQueue` failed, `adminDisputeQueue` stayed empty, and the failure looked like an
        // empty queue rather than a client that could not satisfy the contract. Declaring the field is the
        // whole fix -- the server already enforces it; the client simply has to be able to send it.
        CallableContract(
            name = "getDisputesQueue",
            required = mapOf("purposeRef" to CallableValueType.STRING),
            optional = mapOf(
                "status" to CallableValueType.STRING,
                "reference" to CallableValueType.STRING
            )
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
                "disputeId" to CallableValueType.STRING,
                "requestId" to CallableValueType.STRING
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
        // GAP-015: party-only current appeal eligibility/status. The backend remains the authority.
        CallableContract(
            name = "getMyDisputeAppealStatus",
            required = mapOf("disputeId" to CallableValueType.STRING)
        ),
        CallableContract(name = "getMyDisputeAppealStatuses"),
        // GAP-015: bounded authenticated party-scoped dispute discovery with a stable document-id cursor.
        CallableContract(
            name = "getMyDisputePage",
            optional = mapOf("limit" to CallableValueType.NUMBER, "cursor" to CallableValueType.MAP)
        ),
        // GAP-011: payer-owned, server-paginated immutable receipt history and receipt detail.
        CallableContract(
            name = "getMyPaymentReceiptHistory",
            optional = mapOf("limit" to CallableValueType.NUMBER, "cursor" to CallableValueType.MAP)
        ),
        CallableContract(
            name = "getMyPaymentReceipt",
            required = mapOf("receiptId" to CallableValueType.STRING)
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
        ),
        // REM-027: a job can now hold more than one refund (a partial, then the rest), so its claim
        // id is no longer `REFUND-<jobId>` and cannot be derived on the client. The resident knows
        // the job, so the lookup takes the job and the server picks the latest refund.
        CallableContract(
            name = "readJobRefundStatus",
            required = mapOf("jobId" to CallableValueType.STRING)
        ),
        // GAP-026 / D-2026-11-24-48: THE SERVER PRICES THE JOB.
        //
        // The client used to be the pricing authority: `JobMoney` computed the fee, the client wrote
        // the totals to the job, and the backend validated the result afterwards. That made the first
        // number a resident saw a local calculation. This callable sends only the two amounts the
        // server cannot derive (labour and materials); every rate comes from the server's policy.
        //
        // Note what is deliberately ABSENT from the request: no `commissionBps`, no `platformFee`, no
        // `workerNet`. They are not optional fields -- the server ignores any it receives, and this
        // contract refuses to send a payload carrying one, so a caller cannot even express a rate.
        CallableContract(
            name = "priceJobQuote",
            required = mapOf(
                "laborTotal" to CallableValueType.NUMBER,
                "materialsSubtotal" to CallableValueType.NUMBER
            )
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

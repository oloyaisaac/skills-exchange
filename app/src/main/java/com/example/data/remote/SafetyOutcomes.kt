package com.example.data.remote

/**
 * R10: the outcomes of the trust & safety calls, as the server reported them.
 *
 * Each one distinguishes "the server accepted it" from "the server refused it" from "we never reached
 * the server". The three are not interchangeable: the app may only claim a report was filed, a rating
 * recorded or a guarantor submission accepted when the server said so.
 */
sealed interface GuarantorSubmissionOutcome {
    /** The server wrote the records. [flags] are review signals, not errors (e.g. resubmission). */
    data class Filed(val status: String, val flags: List<String>) : GuarantorSubmissionOutcome

    /** The server refused it, with a sentence written for the person — often naming the duplicate. */
    data class Rejected(val message: String) : GuarantorSubmissionOutcome
}

sealed interface ReportSubmissionOutcome {
    /** Filed. [message] is the server's acknowledgement, including the response target. */
    data class Filed(val reportId: String, val priority: String, val message: String) : ReportSubmissionOutcome

    data class Rejected(val message: String) : ReportSubmissionOutcome
}

sealed interface RatingSubmissionOutcome {
    /** Recorded by the server; [subjectAverage] is the newly derived reputation average (0 if none). */
    data class Recorded(val subjectAverage: Double) : RatingSubmissionOutcome

    data class Rejected(val message: String) : RatingSubmissionOutcome
}

/**
 * R10-P2-02: the outcome of a triage decision on the safety desk.
 *
 * Distinct from [ReportSubmissionOutcome]: this is the operator side, and the server's sentence is
 * shown to the operator instead of a generic "saved".
 */
sealed interface ReportResolutionOutcome {
    data class Recorded(val message: String) : ReportResolutionOutcome
    data class Rejected(val message: String) : ReportResolutionOutcome
}

/**
 * R10-P2-03: what the platform can actually say about an emergency alert.
 *
 * `state` mirrors `functions/src/sosStatus.ts`; [message] is composed on the server and shown
 * verbatim, and [adviseDirectCall] means the person must be told to call emergency services
 * themselves because the platform has not confirmed that anyone was reached.
 */
data class SosDispatchInfo(
    val state: String,
    val message: String,
    val chatMessage: String,
    val adviseDirectCall: Boolean
) {
    /** True while the outcome is still unknown, so the app keeps asking. */
    val isPending: Boolean
        get() = state == "PENDING" || state == "NOT_DISPATCHED"
}

/**
 * R10-P2-02: the report categories the server accepts.
 *
 * Kept in step with `REPORT_CATEGORIES` in `functions/src/reports.ts` by
 * `scripts/check_cross_language_vocab.mjs` — a category the app offers that the server rejects is a
 * dead end for the reporter.
 */
object ReportCategories {
    const val SAFETY = "SAFETY"
    const val FRAUD = "FRAUD"
    const val HARASSMENT = "HARASSMENT"
    const val NO_SHOW = "NO_SHOW"
    const val PAYMENT_ABUSE = "PAYMENT_ABUSE"
    const val OTHER = "OTHER"

    /**
     * The REPORT's status vocabulary, mirroring `REPORT_STATUS` in `functions/src/reports.ts`.
     *
     * Named here as well as the categories because the history screen renders both, and a status
     * spelled as a bare string literal in the UI is a second vocabulary that can drift from the one
     * the server writes. OPEN is a real state (`fileReport` writes it) even though a desk may not
     * decide it -- [DECISIONS] is the subset an operator may move a report TO.
     */
    const val OPEN = "OPEN"
    const val TRIAGING = "TRIAGING"
    const val ACTIONED = "ACTIONED"
    const val DISMISSED = "DISMISSED"

    /** Ordered for the picker: the urgent ones first. */
    val ALL = listOf(SAFETY, FRAUD, HARASSMENT, NO_SHOW, PAYMENT_ABUSE, OTHER)

    /** A free-text reason is accepted only when it names a real category; anything else is OTHER. */
    fun normalise(raw: String?): String {
        val upper = raw?.trim()?.uppercase().orEmpty()
        return if (upper in ALL) upper else OTHER
    }

    /**
     * The decisions the safety desk may record — mirrors the statuses `decideTriage` accepts in
     * `functions/src/reports.ts` (OPEN is not a decision: triage must move a report forward).
     */
    val DECISIONS = listOf(TRIAGING, ACTIONED, DISMISSED)

    /** ACTIONED and DISMISSED close a report and need a written outcome an auditor can read. */
    fun closesReport(decision: String): Boolean = decision == ACTIONED || decision == DISMISSED

    fun isKnownDecision(raw: String?): Boolean = raw?.trim()?.uppercase() in DECISIONS

    fun label(category: String): String = when (category) {
        SAFETY -> "Safety or threats"
        FRAUD -> "Fraud or scam"
        HARASSMENT -> "Harassment"
        NO_SHOW -> "Did not show up"
        PAYMENT_ABUSE -> "Payment abuse"
        else -> "Something else"
    }
}

/**
 * PAY-004: what actually happened to a 50% materials advance.
 *
 * This exists because the previous client did not ask. The resident's approval wrote
 * `materialAdvanceStatus = "DISBURSED"` into the local database and posted a chat line claiming the
 * money had reached the worker's MoMo wallet, while no payout call had ever been made -- and the
 * server callable that performs the payout (`createMoMoMaterialAdvance`) had no client caller at all.
 * A worker reading that screen would reasonably have believed they had been paid.
 *
 * The rule this type encodes: monetary outcomes carry integer minor units only. [Disbursed] means
 * the provider confirmed settlement; [Pending] means the server initiated the payout but the wallet
 * has not confirmed. [Failed] is an explicit refusal. [Unconfirmed] covers an ambiguous or malformed
 * response and must never be treated as either a zero amount or proof that no payout started.
 */
sealed interface MaterialAdvanceResult {
    /** The provider confirmed the payout completed; the amount is in integer minor units. */
    data class Disbursed(val amountMinor: Long) : MaterialAdvanceResult

    /** The server initiated the payout; the wallet has not settled yet. Amount is in minor units. */
    data class Pending(val amountMinor: Long, val message: String) : MaterialAdvanceResult

    /** The server explicitly refused the request. [message] is written for the person. */
    data class Failed(val message: String) : MaterialAdvanceResult

    /** The response is ambiguous; preserve the local request and refresh before retrying. */
    data class Unconfirmed(val message: String) : MaterialAdvanceResult
}

/**
 * REM-027: what happened when a party tried to raise a dispute.
 *
 * Two cases only, because filing is synchronous and server-authoritative: either the server recorded
 * a dispute and returned a bound receipt, or filing was refused/could not be confirmed. A lost
 * response can leave a durable dispute; failure is never proof that nothing exists. Only a validated
 * receipt may produce a new local filed projection. Check existing cases before retrying uncertainty.
 */
sealed interface DisputeFiledResult {
    /**
     * The dispute exists on the server. [responseDeadline] is the epoch-millis deadline the SERVER
     * recorded, not one this client computed -- the workflow core sets it at filing time precisely so
     * the window cannot be decided later by whoever holds the document.
     */
    data class Filed(
        val disputeId: String,
        val responseDeadline: Long,
        val jobId: String,
        val reportedBy: String,
        val reportedUserId: String,
        val reference: String
    ) : DisputeFiledResult

    /** Filing was refused or could not be confirmed; this does NOT prove that nothing was filed. */
    data class Failed(val message: String) : DisputeFiledResult
}

/**
 * INCIDENT-01: what happened to a safety incident report.
 *
 * [immediateAction] is the server's own word for what it did at intake, and the screen must show it
 * rather than infer: `FREEZE_ACCOUNT`/`FREEZE_AND_PAGE_SAFETY_OFFICER` mean a named account was frozen;
 * `PAGE_SAFETY_OFFICER` means a critical report with no named account paged the officer without a freeze.
 * `NONE` means no freeze or page occurred and the report was recorded for review.
 */
sealed interface IncidentSubmissionOutcome {
    data class Filed(
        val incidentId: String,
        val immediateAction: String,
        val message: String
    ) : IncidentSubmissionOutcome

    data class Rejected(val message: String) : IncidentSubmissionOutcome
}

/**
 * REVIEW-MOD: what happened to a report about a review.
 *
 * There is no "hidden" variant on purpose. Filing a report hides nothing — a moderator who is not a
 * party decides it later — and a client that could claim otherwise would tell someone their reputation
 * had been fixed when it had not.
 */
sealed interface ReviewReportOutcome {
    data class Filed(val reportId: String, val message: String) : ReviewReportOutcome

    data class Rejected(val message: String) : ReviewReportOutcome
}

/**
 * GAP-013: what happened to a provider's response to a review about them.
 *
 * One response per review, enforced server-side: a second attempt is [Rejected], never an
 * overwrite, so this type deliberately has no "updated" variant.
 */
sealed interface ReviewResponseOutcome {
    data class Responded(val message: String) : ReviewResponseOutcome

    data class Rejected(val message: String) : ReviewResponseOutcome
}

/**
 * INT-012: what happened to a data-correction request.
 *
 * A correction is a REQUEST, not a write: the server validates the field against its allowlist,
 * reads the current value itself, and an operator decides. [Requested] therefore carries only the
 * request id and its due date -- never a claim that the record has changed.
 */
sealed interface DataCorrectionOutcome {
    data class Requested(val requestId: String, val dueAtMillis: Long?) : DataCorrectionOutcome

    data class Withdrawn(val requestId: String) : DataCorrectionOutcome

    data class Rejected(val message: String) : DataCorrectionOutcome
}

/**
 * REVIEW-MOD: the result of moderating a review. Admin-only, and the only call that can change what a
 * profile shows.
 *
 * [visibility] is the review's state AFTER the decision, so a caller never guesses whether HIDE landed.
 */
sealed interface ReviewModerationOutcome {
    data class Decided(val status: String, val visibility: String, val message: String) : ReviewModerationOutcome

    data class Rejected(val message: String) : ReviewModerationOutcome
}

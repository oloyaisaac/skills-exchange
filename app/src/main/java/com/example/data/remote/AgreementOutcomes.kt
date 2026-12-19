package com.example.data.remote

/**
 * PHASE 4 / §11: what came back from proposing or accepting a job agreement.
 *
 * Deliberately not a Boolean. "Signed" and "not signed" would collapse three states that matter:
 *
 *  * the proposal was recorded and now waits on the other party;
 *  * the agreement BINDS, which means the total both parties accepted is now the figure a dispute is
 *    argued against;
 *  * the server refused, with a sentence written for a person ("safetyConditions is required: an
 *    agreement missing it is not an agreement").
 *
 * A client that showed a tick for the first would be telling somebody their terms were agreed when
 * the other party has not seen them.
 */
sealed interface AgreementProposalResult {
    data class Proposed(
        val agreementRef: String,
        val version: Int,
        val totalUgx: Long,
        /** True when this replaced an earlier version rather than being the original. */
        val amended: Boolean,
        /** Roles ("client", "provider") that still have to accept THIS version. */
        val outstandingRoles: List<String>,
    ) : AgreementProposalResult

    data class Failed(val message: String) : AgreementProposalResult
}

sealed interface AgreementAcceptanceResult {
    data class Accepted(
        val agreementRef: String,
        val version: Int,
        /**
         * True only when BOTH parties have accepted this exact content, which is the moment §11 says
         * the terms are in force. False means "recorded, waiting on the other party".
         */
        val binding: Boolean,
    ) : AgreementAcceptanceResult

    data class Failed(val message: String) : AgreementAcceptanceResult
}

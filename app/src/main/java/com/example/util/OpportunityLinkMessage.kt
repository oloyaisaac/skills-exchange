package com.example.util

/**
 * Why an SMS deep link produced no offer.
 *
 * The server distinguishes these on purpose, and collapsing them into one "not found" would throw away
 * the only information the worker can act on:
 *
 * - [NOT_ELIGIBLE] — this link was issued for a different worker, or the worker is no longer in the
 *   contacted group. Forwarding the SMS does not share the job. Telling the recipient "not found"
 *   instead would be indistinguishable from a broken link.
 * - [JOB_CLOSED] — the link was theirs, and the job is gone. The useful next step is "look at other
 *   jobs", not "check your link".
 * - [INVALID] — forged, expired, or mangled. Deliberately **not** distinguished from each other:
 *   the server returns the same answer for a forged reference and a real-but-past one, so a guess
 *   cannot confirm that a job exists.
 */
enum class OpportunityLinkMessage {
    NOT_ELIGIBLE,
    JOB_CLOSED,
    INVALID
}

/**
 * What the server answered when the app exchanged a deep-link reference.
 *
 * There is no `attemptNumber`: a link names a job and a worker, not a dispatch round, and a job can be
 * dispatched more than once. The client resolves the attempt itself from the deterministic
 * `dispatch_{jobId}_{n}` ids, which keeps the server's projection to what the link actually asserts.
 */
data class ResolvedOpportunityLink(
    val status: String,
    val jobId: String,
    val serviceLabel: String,
    /** District-level only. Absent for a closed job, which is the answer that matters then. */
    val areaLabel: String = "",
    val budgetUgx: Long? = null
)

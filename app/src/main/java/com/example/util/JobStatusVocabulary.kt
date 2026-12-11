package com.example.util

import com.example.data.db.JobStatus

/**
 * N4: the app speaks three different job-status vocabularies, and they do not agree.
 *
 *   - Job creation and the kanban board use display labels: `Requested`, `Accepted`,
 *     `In Progress`, `Review`, `Completed`.
 *   - [JobStatus] — the state machine that authorizes every transition — uses upper-case
 *     enum values: `POSTED`, `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`.
 *   - `firestore.rules` uses a third set: `REQUESTED`, `QUOTED`, `ACCEPTED_FUNDED`.
 *
 * The consequence was that a newly created job (`"Requested"`) could never change status:
 * `JobStatus.fromValue("Requested")` returns null, so every transition failed closed, and the
 * kanban's `"Accepted"` / `"In Progress"` / `"Review"` targets failed the same way. The button
 * appeared to do nothing.
 *
 * This object is the single boundary where a stored or display value is turned into the canonical
 * [JobStatus]. It is deliberately a pure function so it can be unit-tested without Android.
 *
 * It does NOT renumber the `firestore.rules` vocabulary: those rules are source-only today (see
 * N9, nothing deploys them), so changing their words would be churn against a contract that has
 * never shipped. See [firestoreValue] for how the local value is presented to the cloud.
 */
object JobStatusVocabulary {

    /**
     * Display label to canonical status.
     *
     * Covers the labels the kanban actually sends and the ones stored on existing rows, plus the
     * canonical values themselves so this is idempotent.
     */
    private val ALIASES: Map<String, JobStatus> = buildMap {
        for (status in JobStatus.entries) put(status.value.lowercase(), status)
        // Display labels used by the pipeline board, and the legacy stored value written by
        // addJobPost() before this normaliser existed.
        put("requested", JobStatus.POSTED)
        put("accepted", JobStatus.ACCEPTED)
        put("in progress", JobStatus.IN_PROGRESS)
        // REM-109: the word the DISPATCHER and the cloud rules use for a job that has quotes on it is
        // "QUOTED" (upper case), and the board renders the same state as "Quoted". Neither spelling is a
        // [JobStatus] value -- the local enum calls this state `QUOTING` -- so without these two aliases
        // `canonical("Quoted")` returned null and `firestoreValue` fell through to its identity branch,
        // handing the unmapped string "Quoted" to a caller that needed "QUOTED". That is the same class of
        // bug as REM-109 itself: a status the pipeline believes in, written in a vocabulary the dispatcher
        // does not accept, so nothing dispatches and nothing errors.
        put("quoting", JobStatus.QUOTING)
        put("quoted", JobStatus.QUOTING)
        put("review", JobStatus.COMPLETED)
        put("completed", JobStatus.COMPLETED)
        put("worker selected", JobStatus.WORKER_SELECTED)
        put("en route", JobStatus.WORKER_EN_ROUTE)
        put("arrived", JobStatus.ARRIVED)
        put("payment released", JobStatus.PAYMENT_RELEASED)
        put("disputed", JobStatus.DISPUTED)
        put("cancelled", JobStatus.CANCELLED)
        put("expired", JobStatus.EXPIRED)
    }

    /**
     * Resolves a stored/display status to its canonical value, or null when it genuinely is not a
     * job status. Null must keep meaning "reject", so an unknown string can never move a job.
     */
    fun canonical(value: String?): JobStatus? {
        val key = value?.trim()?.lowercase() ?: return null
        if (key.isEmpty()) return null
        return ALIASES[key]
    }

    /**
     * The canonical, display-safe label for a stored status.
     *
     * Old rows store `"Requested"`, which is not a [JobStatus] value; the kanban compares against
     * these labels, so it must keep seeing a label it recognises. Unknown values are returned
     * unchanged rather than hidden, so bad data stays visible instead of silently disappearing.
     */
    fun displayLabel(value: String?): String = when (canonical(value)) {
        JobStatus.POSTED -> "Requested"
        JobStatus.ACCEPTED -> "Accepted"
        JobStatus.IN_PROGRESS -> "In Progress"
        JobStatus.COMPLETED -> "Completed"
        // QUOTING and WORKER_SELECTED are intermediate setup states the board has no column for.
        // They belong with "Requested" so a job stays visible while the owner walks the pipeline,
        // instead of disappearing between taps.
        JobStatus.WORKER_SELECTED -> "Requested"
        JobStatus.WORKER_EN_ROUTE -> "In Progress"
        JobStatus.ARRIVED -> "In Progress"
        JobStatus.DISPUTED -> "Disputed"
        JobStatus.CANCELLED -> "Cancelled"
        JobStatus.EXPIRED -> "Expired"
        JobStatus.PAYMENT_RELEASED -> "Completed"
        JobStatus.DRAFT -> "Requested"
        JobStatus.QUOTING -> "Requested"
        null -> value ?: ""
    }

    /**
     * The status value written to Firestore.
     *
     * `firestore.rules` authorises job updates against the `REQUESTED` / `QUOTED` /
     * `ACCEPTED_FUNDED` vocabulary, so the local canonical value is translated here rather than at
     * each call site. Anything with no cloud equivalent is passed through unchanged — better an
     * obviously-unmapped value than a silent, wrong one.
     */
    fun firestoreValue(value: String?): String = when (canonical(value)) {
        JobStatus.DRAFT, JobStatus.POSTED -> "REQUESTED"
        JobStatus.QUOTING -> "QUOTED"
        JobStatus.WORKER_SELECTED, JobStatus.ACCEPTED -> "ACCEPTED_FUNDED"
        JobStatus.WORKER_EN_ROUTE, JobStatus.ARRIVED, JobStatus.IN_PROGRESS -> "IN_PROGRESS"
        JobStatus.COMPLETED -> "COMPLETED"
        JobStatus.PAYMENT_RELEASED -> "RELEASED"
        JobStatus.DISPUTED -> "DISPUTED"
        JobStatus.CANCELLED -> "CANCELLED"
        // REM-110: EXPIRED is its own state, not a flavour of CANCELLED.
        //
        // It used to map to "CANCELLED", which is lossy in both directions: the server could not tell,
        // for any job, whether a resident withdrew it or whether it simply ran out of time -- and those
        // have opposite implications for the resident's reliability record and for whether the job may
        // be reposted. `firestore.rules` already treats the two as different terminal states (CANCELLED
        // and EXPIRED are both absent from Case 5's cancellable set, precisely so a finished job is
        // never re-cancelled), so writing the local EXPIRED as CANCELLED was also the only way a
        // legitimate expiry could be recorded under a status the rules never expected from that path.
        JobStatus.EXPIRED -> "EXPIRED"
        null -> value ?: ""
    }
}

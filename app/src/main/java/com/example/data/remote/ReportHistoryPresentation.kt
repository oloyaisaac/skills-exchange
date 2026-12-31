package com.example.data.remote

/**
 * GAP-007 AC4: how a report's server state is DESCRIBED to the person who filed it.
 *
 * WHY THIS IS NOT IN THE COMPOSABLE. The screen has to say what a status means, and a status is the
 * one thing a person filing an abuse report actually wants to read. Putting that wording in a `when`
 * branch inside a `@Composable` makes it untestable -- the kotlin-check stubs cannot type-check
 * Compose (see `verification/kotlin-check`), so wording that lives in a composable is wording no test
 * in this repository can reach. Here it is a pure function over three fields and can be asserted
 * directly.
 *
 * The rule that shapes every branch below: DO NOT PROMISE MORE THAN THE SERVER SAID. A report is
 * ACTIONED when an operator decided something, not necessarily when the person got what they wanted;
 * a report is DISMISSED when it was read and not actioned, which is a real outcome and not a failure
 * of the form. The screen must never render DISMISSED as "resolved", because a person who reads
 * "resolved" about a harassment report that was dismissed has been told something false.
 */
object ReportHistoryPresentation {

    /**
     * The heading for a row's status.
     *
     * An unrecognised status is passed through unchanged rather than coerced to a known one: if the
     * server grows a state this build does not know, showing its raw name is honest, and the
     * alternative -- mapping it to "Pending" -- would show a closed report as still open.
     */
    fun statusLabel(status: String): String = when (status.trim().uppercase()) {
        ReportCategories.OPEN -> "Waiting for review"
        ReportCategories.TRIAGING -> "Being reviewed"
        ReportCategories.ACTIONED -> "Action taken"
        ReportCategories.DISMISSED -> "Reviewed — no action taken"
        // Upper-cased to match the branch above: the fallback must not render a differently-cased
        // version of the same state depending on how the document happened to be written.
        else -> status.trim().uppercase().ifBlank { "Unknown" }
    }

    /**
     * The sentence under the heading: what happens next, in the person's terms.
     *
     * [isPastFirstResponseAt] is passed in rather than computed from the clock inside, so the caller
     * (and the test) decides what "now" is. A screen that computed `System.currentTimeMillis()` while
     * rendering would disagree with the row it just labelled if the composition is slow.
     */
    fun nextStep(status: String, isPastFirstResponse: Boolean, hasOutcome: Boolean): String =
        when (status.trim().uppercase()) {
            ReportCategories.OPEN ->
                if (isPastFirstResponse) {
                    "Past the expected first response. You can follow up with support; the report is still open."
                } else {
                    "An operator has not picked this up yet."
                }
            ReportCategories.TRIAGING -> "An operator is looking at this now."
            ReportCategories.ACTIONED ->
                if (hasOutcome) "An operator recorded a decision." else "An operator took action."
            ReportCategories.DISMISSED ->
                // The important sentence in the whole file. A dismissal is a decision, not a lost
                // report, and saying so is what stops a person re-filing the same thing five times.
                "An operator reviewed this and decided no action was needed."
            else -> "The platform reported a state this version of the app does not recognise."
        }

    /**
     * What the report is ABOUT, so a list of several rows is readable without opening each one.
     *
     * A message report names the job it happened in; an account report names the account. Both come
     * from fields the SERVER wrote, never from a re-resolved profile -- the name a report was filed
     * against is part of the record.
     */
    fun subjectLine(item: ReportHistoryItem): String = when {
        item.messageRef ->
            "A message in job ${item.jobId.ifBlank { "(unknown)" }}"
        item.subjectName.isNotBlank() -> item.subjectName
        item.subjectUid.isNotBlank() -> "Account ${item.subjectUid}"
        else -> "An account"
    }

    /** The category, spelled for a person rather than for the server. */
    fun categoryLabel(category: String): String = when (category) {
        ReportCategories.SAFETY -> "Safety"
        ReportCategories.FRAUD -> "Fraud"
        ReportCategories.HARASSMENT -> "Harassment"
        ReportCategories.NO_SHOW -> "Did not show up"
        ReportCategories.PAYMENT_ABUSE -> "Payment abuse"
        ReportCategories.OTHER -> "Other"
        else -> category
    }

    /**
     * The empty state, which must NOT conflate two different situations.
     *
     * "You have not filed any reports" and "this screen could not reach the server" look identical on
     * an empty list and mean opposite things. [isSignedIn] and [hadError] are separate arguments for
     * that reason.
     */
    fun emptyMessage(isSignedIn: Boolean, hadError: Boolean): String = when {
        !isSignedIn -> "Sign in to see the reports you have filed."
        hadError -> "Could not load your reports right now. Filing still works; this is only the history view."
        else -> "You have not filed any reports. That is the outcome this screen wants to have nothing to show for."
    }
}

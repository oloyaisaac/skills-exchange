package com.example.data.remote

/**
 * GAP-010: which trades need a licence, and what the user is told about it.
 *
 * THIS IS THE THIRD COPY of the list, and the reason is not laziness. `firestore.rules` needs it to
 * REFUSE a quote and cannot import Kotlin; `functions/src/tradeLicensing.ts` needs it to decide and
 * to explain; and this copy exists so the quote form can say "Electrical work needs a licence" and
 * disable the button, instead of letting a worker fill in a form that the server will reject with a
 * permission-denied they cannot read. `scripts/check_licensing_policy.mjs` fails if the three
 * disagree, so the duplication is a rendering of one policy rather than three guesses.
 *
 * The long-term fix is to move quote creation behind a callable, which would leave one copy. That is
 * the same conclusion GAP-009's note reaches, and the same larger change.
 */
object TradeLicensing {

    /**
     * Trades that require a licence before quoting. Mirrors `requiresLicence()` in `firestore.rules`
     * and `REGULATED_TRADES` in `functions/src/tradeLicensing.ts`, key for key.
     */
    val REGULATED_TRADES: Set<String> = setOf(
        "Electrical",
        "Plumbing",
        "Fumigation",
        "AutoElectrical",
        "Fitness"
    )

    /** True when this trade's quotes are gated on a licence. Unknown trades are NOT treated as regulated. */
    fun requiresLicence(trade: String?): Boolean =
        trade != null && REGULATED_TRADES.contains(trade.trim())

    /** How a licence's state is described to the worker who submitted it. */
    fun statusLabel(status: String?): String = when (status?.trim()?.uppercase()) {
        "APPROVED" -> "Approved"
        "PENDING" -> "Being reviewed"
        "REJECTED" -> "Not accepted"
        "EXPIRED" -> "Expired"
        else -> "Not submitted"
    }

    /**
     * Why the quote button is disabled, or null when it is not.
     *
     * [hasApprovedLicence] is the caller's answer to "does this worker hold an APPROVED licence for
     * THIS trade", and it must come from the worker's own licence record, not from a boolean on the
     * profile: a licence is issued for one trade, and a plumber's certificate says nothing about
     * mains wiring.
     */
    fun quoteBlockedReason(trade: String?, hasApprovedLicence: Boolean): String? {
        if (!requiresLicence(trade)) return null
        if (hasApprovedLicence) return null
        return "Only licensed ${trade!!.trim()} workers can quote for this job. " +
            "Add your licence reference in your account settings and it will be reviewed."
    }

    /**
     * What the job card says to a RESIDENT about a regulated trade.
     *
     * A resident posting electrical work is entitled to know that the platform will check a licence
     * before anyone can quote -- it is the reason to trust the quotes that arrive, and it stops them
     * wondering why the board is quiet.
     */
    fun postingNotice(trade: String?): String? =
        if (!requiresLicence(trade)) null
        else "This is a regulated trade. Every worker who quotes must hold an approved licence."
}

/**
 * GAP-010: read the expiry a reviewer typed on a licence.
 *
 * THREE ANSWERS, NOT TWO, and the distinction is the whole point:
 *
 *   - `""` (or blank)  -> `0L`, meaning the authority issued a licence that does not expire.
 *   - a date or millis -> that instant.
 *   - anything else    -> `null`, meaning "ask again".
 *
 * Collapsing the first and third into `0L` would turn a typo into a permanent licence: the operator
 * sees "approved", the Firestore quote rule sees `expiresAt == 0` and never expires it, and a lapsed
 * gas certificate becomes quotable forever. That failure is silent, which is why this lives here --
 * in `kotlin-check`'s compile set, with executed assertions -- rather than as a private helper in a
 * ViewModel no local check can reach.
 *
 * Why 0 is 0 and not null: the epoch is a real instant and the server's wire format uses 0 for
 * "never", so a reviewer who deliberately types 0 gets the meaning they asked for.
 */
fun parseExpiry(raw: String): Long? {
    val text = raw.trim()
    if (text.isEmpty()) return 0L
    text.toLongOrNull()?.let { return if (it >= 0) it else null }
    return try {
        // Non-lenient on purpose: SimpleDateFormat accepts 2027-02-30 and rolls it to March 2nd,
        // which would record an expiry date the certificate does not carry.
        val format = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
        format.isLenient = false
        format.parse(text)?.time
    } catch (e: Exception) {
        null
    }
}

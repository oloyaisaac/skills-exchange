package com.example.util

/**
 * Extracts the opaque reference from an opportunity deep link.
 *
 * ## Why the reference is parsed on the client at all
 *
 * The SMS body is `... Open: https://<host>/j/<reference>`. Tapping it may open the app through an
 * intent filter, or — when the app is not installed, or the link is pasted into a browser — do nothing
 * useful. Parsing the reference here rather than relying solely on an intent filter means the same
 * code path serves both: the Activity can read an incoming `VIEW` intent, and a worker who pastes the
 * link into the app's own search box still lands on the right screen.
 *
 * ## What it deliberately does not do
 *
 * It does not validate the reference. Only the server can: the reference is an HMAC over
 * (job, worker, day), and the client has no key. A client-side check would either duplicate the
 * server's rule (and drift from it) or pretend to security it cannot provide. Malformed input is
 * rejected early only to avoid a pointless round trip; everything else is the server's answer.
 */
object OpportunityLink {

    /** The path segment the backend puts the reference behind. */
    const val PATH_PREFIX = "/j/"

    /**
     * The reference in [url], or null when [url] is not an opportunity link.
     *
     * Accepts a bare reference too, because the app may be handed one by a test or by a future in-app
     * entry point, and rejecting it there would be an arbitrary restriction rather than a safety one.
     */
    fun referenceFrom(url: String?): String? {
        val text = url?.trim().orEmpty()
        if (text.isEmpty()) return null

        val marker = text.indexOf(PATH_PREFIX)
        val candidate = if (marker >= 0) {
            // Everything after the marker, stopping at the first query/fragment so a link with tracking
            // parameters appended still resolves. Truncating at the marker rather than requiring a
            // well-formed URL is deliberate: hosts change, schemes vary, and the reference is the only
            // part the server needs.
            text.substring(marker + PATH_PREFIX.length)
                .takeWhile { it != '?' && it != '#' && it != '&' }
        } else {
            text
        }

        return candidate.takeIf { isPlausibleReference(it) }
    }

    /**
     * Cheap shape check: the backend issues `base64url(HMAC-SHA256)[:16]`, so 16 url-safe characters.
     *
     * This is a filter against obvious mistakes (a whole URL, a job id, an email), not a validator. A
     * forged reference of the right shape passes here and is rejected by the server, which is the
     * correct division: the client must never be the thing that decides a link is genuine.
     */
    fun isPlausibleReference(value: String): Boolean {
        if (value.length != REFERENCE_LENGTH) return false
        return value.all { it.isLetterOrDigit() || it == '-' || it == '_' }
    }

    /** Kept in step with `REFERENCE_LENGTH` in `functions/src/messaging/opportunityLinks.ts`. */
    const val REFERENCE_LENGTH = 16
}

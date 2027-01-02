package com.example.util

/**
 * AUDIT-R34: which external links the app is allowed to open.
 *
 * The place links shown under a Google Maps search come from the *model's* grounding metadata, relayed
 * by `searchLocalPlaces`. They are model output, not a constant: a prompt-injected or malformed
 * response can carry any URI at all.
 *
 * The backend bounds the URI's length but not its scheme, and the UI rendered "Open in Google Maps"
 * over whatever arrived. Once that label is made clickable (which it has to be, or it is a button that
 * does nothing), an unvalidated `intent:`, `file:`, `tel:` or `javascript:` URI would be handed
 * straight to the platform's intent resolver.
 *
 * Only web links are opened, and only HTTPS: the grounding URIs Google returns are `https://`, and a
 * downgrade to plain HTTP buys nothing here. Anything else is treated as "no link", so the card simply
 * does not offer one.
 */
object ExternalLinks {

    /** The schemes a grounding place link may use. */
    private val ALLOWED_SCHEMES = setOf("https")

    /**
     * True when [uri] is a well-formed web link this app will open.
     *
     * Deliberately strict: a scheme must be present and allowed, and a host must follow it. A
     * scheme-relative value (`//evil.example`), a bare path, or a blank string is not a link.
     */
    fun isOpenableMapUri(uri: String?): Boolean {
        val value = uri?.trim().orEmpty()
        if (value.isEmpty()) return false
        // Reject control characters and whitespace outright: they are how a URI is smuggled past a
        // naive prefix check (`https://ok\nintent:...`).
        if (value.any { it.isWhitespace() || it.isISOControl() }) return false

        val separator = value.indexOf("://")
        if (separator <= 0) return false
        val scheme = value.substring(0, separator).lowercase()
        if (scheme !in ALLOWED_SCHEMES) return false

        val rest = value.substring(separator + 3)
        // A host must be present before any path, query or fragment.
        val host = rest.substringBefore('/').substringBefore('?').substringBefore('#')
        if (host.isEmpty()) return false
        // No credentials in the authority: `https://accounts.google.com@evil.example/` reads as
        // Google to a human and resolves to evil.example.
        if (host.contains('@')) return false
        return true
    }

    /** The URI to open, or null when the card must not offer a link at all. */
    fun openableMapUri(uri: String?): String? =
        if (isOpenableMapUri(uri)) uri?.trim() else null
}

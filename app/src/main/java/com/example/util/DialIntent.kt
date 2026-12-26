package com.example.util

/**
 * REM-073: build a dialler URI without holding `CALL_PHONE`.
 *
 * `Intent.ACTION_DIAL` opens the dialler with the number already typed and leaves the call button to
 * the user, which is why it needs no permission at all. `ACTION_CALL` is the one that would need
 * `CALL_PHONE` -- and it places the call immediately, which is the wrong affordance for a safety
 * action: the user should see who they are about to ring and on what number.
 *
 * Pure on purpose. The interesting part is not the intent, it is deciding whether the number is one we
 * are willing to put in front of the user, and that decision is worth testing on its own.
 */
object DialIntent {

    /**
     * A dialable number, or null when the value is not one.
     *
     * Ugandan numbers are written several ways (`0772…`, `+256772…`, `256772…`) and the safety numbers
     * are short codes and emergency numbers. Rather than pattern-match a country's numbering plan -- which
     * would reject every valid number the plan changes -- this accepts a leading `+` and then
     * digits, spaces, hyphens and parentheses, and requires enough digits to be a real number.
     *
     * Deliberately strict about *everything else*: a string containing a letter, a newline, a `;` or a
     * `#` is rejected. `ACTION_DIAL` URIs support `,` and `;` as dial-pause and wait characters, and a
     * pasted value containing them would silently dial a second number or an extension.
     */
    fun normalize(raw: String?): String? {
        val trimmed = raw?.trim().orEmpty()
        if (trimmed.isEmpty()) return null

        // Strip the separators number plans use for readability, then require digits and an optional
        // leading '+'. Anything left over is not formatting, it is content we will not dial.
        val compact = trimmed.replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
        val plus = compact.startsWith("+")
        val digits = if (plus) compact.substring(1) else compact

        if (digits.isEmpty()) return null
        // Every character must be a digit. This is what rejects `;`, `,`, `#`, `*`, letters and the
        // `tel:` prefix somebody will eventually pass in by mistake.
        if (!digits.all { it in '0'..'9' }) return null
        // Three digits admits the short codes a safety flow may need (`999`, `112`); two would admit a
        // typo. Upper bound is E.164's maximum without the '+'.
        if (digits.length < 3 || digits.length > 15) return null

        return if (plus) "+$digits" else digits
    }

    /**
     * The URI to hand to `ACTION_DIAL`, or null when [raw] is not dialable.
     *
     * `tel:` is URI-encoded by construction here: the accepted set after [normalize] is only digits and
     * a leading `+`, both of which are safe in a URI path, so no percent-encoding step is needed and
     * none is done -- a hand-rolled encoder is where a `+` turns into a space.
     */
    fun dialUri(raw: String?): String? {
        val number = normalize(raw) ?: return null
        return "tel:$number"
    }
}

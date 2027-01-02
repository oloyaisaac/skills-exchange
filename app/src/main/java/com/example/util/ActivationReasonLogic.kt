package com.example.util

/**
 * The client half of the operator-reason rule for `setWorkerActivationStatus`.
 *
 * The server refuses an activation or suspension with no stated reason, because the audit row it writes
 * exists to answer *why* a person's job alerts -- their income -- were switched off or back on. An
 * earlier version of the callable read `data?.reason` and the typed contract declared no such field, so
 * `payload()` dropped the operator's explanation and every `WORKER_ACTIVATE` / `WORKER_SUSPEND` row was
 * recorded with no reason at all.
 *
 * This object holds the rules both sides must agree on, in a file with no Android or Compose dependency,
 * so the agreement is a test rather than a hope. [MIN_LENGTH] and [MAX_LENGTH] mirror
 * `REASON_MIN_LENGTH` and `REASON_MAX_LENGTH` in `functions/src/admin.ts`; a test in
 * `ActivationReasonLogicTest` pins the pair, and the server stays the authority.
 */
object ActivationReasonLogic {

    /**
     * Shortest reason that counts as one.
     *
     * The same value the server enforces. It is not a security boundary -- the server refuses anything
     * shorter regardless of what the client sends -- it is there so the operator is told before the round
     * trip instead of after it.
     */
    const val MIN_LENGTH: Int = 5

    /** Longest reason the server will store. Anything longer is truncated there, not rejected. */
    const val MAX_LENGTH: Int = 500

    /**
     * The sanitised form of a reason, matching the server's `sanitizeReason`.
     *
     * Control and format characters are collapsed to single spaces and runs of whitespace are reduced,
     * so what the operator sees in the field is what the audit trail will hold. Truncation at
     * [MAX_LENGTH] steps back one place if the cut would split a surrogate pair.
     */
    fun normalize(raw: String?): String {
        if (raw == null) return ""
        val builder = StringBuilder()
        var lastWasSpace = false
        for (char in raw) {
            if (char.category == CharCategory.FORMAT) {
                // Zero-width joiners and other format characters are removed outright rather than
                // becoming a space. The server's `sanitizeReason` strips them with `\p{Cf}`, and the two
                // sides must agree byte for byte or the stored reason differs from the one shown.
                continue
            }
            if (char.isWhitespace() || char.isISOControl()) {
                if (!lastWasSpace && builder.isNotEmpty()) builder.append(' ')
                lastWasSpace = true
            } else {
                builder.append(char)
                lastWasSpace = false
            }
        }
        val collapsed = builder.toString().trim()
        if (collapsed.length <= MAX_LENGTH) return collapsed
        // A high surrogate at the cut point is the first half of a character whose second half was cut
        // off; storing it alone leaves a value that does not round-trip through JSON.
        val cut = collapsed.substring(0, MAX_LENGTH)
        return if (cut.last().isHighSurrogate()) cut.dropLast(1).trim() else cut.trim()
    }

    /** True when [raw] is a reason the server will accept. */
    fun isSubmittable(raw: String?): Boolean = normalize(raw).length >= MIN_LENGTH

    /**
     * What the operator should be told when a reason is too short.
     *
     * One sentence, phrased for a person rather than a validator, and it says what happens to the text:
     * the audit trail is the reason this field exists, so the message names it.
     */
    fun guidance(): String =
        "Give a reason of at least $MIN_LENGTH characters: it is recorded with your account in the audit trail."
}

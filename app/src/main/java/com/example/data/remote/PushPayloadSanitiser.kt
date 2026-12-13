package com.example.data.remote

/**
 * R05-P2-02: sanitises push payload data before it is used.
 *
 * `onMessageReceived` copied `data["jobId"]` and `data["type"]` straight into an Intent extra and
 * into the notification shade. Push payloads are sender-controlled, so a compromised or buggy
 * sender could inject an arbitrary string into an Intent, and a huge title could flood the shade.
 * The rules are pure and live here so they are unit-testable without an Android runtime.
 */
object PushPayloadSanitiser {

    const val DEFAULT_TYPE = "GENERAL"
    const val MAX_TITLE_LENGTH = 120
    const val MAX_BODY_LENGTH = 500
    const val MAX_TYPE_LENGTH = 32

    private val JOB_ID_PATTERN = Regex("^[A-Za-z0-9_-]{1,64}$")
    private val TYPE_PATTERN = Regex("^[A-Z_]{1,32}$")

    /** A job id, or "" when the value is not shaped like one. Never a free-form string. */
    /**
     * Dispatch attempts are bounded by `DISPATCH_MAX_ATTEMPTS_PER_RADIUS`; a value far outside that is
     * not a real attempt, and accepting it would let a payload choose an arbitrary document to read.
     */
    private const val MAX_ATTEMPT_NUMBER = 1000

    /** Long enough for any real MoMo reference, short enough that a payload cannot bloat a state flow. */
    private const val MAX_TRANSACTION_REF_LENGTH = 128

    private val TRANSACTION_REF_PATTERN = Regex("^[A-Za-z0-9_.-]+$")

    /**
     * Mirrors `TERMINAL_COLLECTION_STATES` in `functions/src/collectionStatusPush.ts`. Duplicated
     * deliberately in two places, because the client must not trust the server to be the only
     * validator of a string it is about to render.
     */
    private val TERMINAL_COLLECTION_STATUSES = setOf("SUCCESSFUL", "FAILED", "CANCELLED", "TIMEOUT")

    fun sanitiseJobId(raw: String?): String =
        raw?.trim()?.takeIf { JOB_ID_PATTERN.matches(it) } ?: ""

    /**
     * MATCH-011: the dispatch attempt number a push names, or null when it does not.
     *
     * A push is sender-controlled data. The attempt number selects which document the offer screen
     * reads, so it is parsed as a positive bounded integer rather than interpolated into a path — a
     * `"1/../../users/x"` arriving here must not become a Firestore path.
     *
     * `null` rather than `0` for absent: a missing attempt number means the push is not an offer, and
     * the caller must not invent attempt zero to show one.
     */
    fun sanitiseAttemptNumber(raw: String?): Int? {
        val parsed = raw?.trim()?.toIntOrNull() ?: return null
        return parsed.takeIf { it in 1..MAX_ATTEMPT_NUMBER }
    }

    /**
     * REM-061: an MTN transaction reference, or "" when it is not one.
     *
     * The reference is the idempotency key the payment screen uses to decide whether a push is about
     * *its* transaction, so a hostile or corrupt one must not match. MTN references are
     * alphanumeric with hyphens and underscores; anything else, or anything implausibly long, is
     * refused rather than trimmed into something that might collide with a real one.
     */
    fun sanitiseTransactionRef(raw: String?): String {
        val candidate = raw?.trim() ?: return ""
        if (candidate.length !in 1..MAX_TRANSACTION_REF_LENGTH) return ""
        return candidate.takeIf { TRANSACTION_REF_PATTERN.matches(it) } ?: ""
    }

    /**
     * REM-061: a collection status the server is allowed to report, or "" for anything else.
     *
     * Allowlisted rather than passed through. The push carries a status that a screen will render as
     * a statement about somebody's money, and an unvalidated string there is an unvalidated claim.
     */
    fun sanitiseCollectionStatus(raw: String?): String {
        val candidate = raw?.trim()?.uppercase() ?: return ""
        return candidate.takeIf { it in TERMINAL_COLLECTION_STATUSES } ?: ""
    }

    /** An upper-snake-case notification type, or "GENERAL". */
    fun sanitiseType(raw: String?): String {
        val candidate = raw?.trim()?.uppercase()?.take(MAX_TYPE_LENGTH)
        return candidate?.takeIf { TYPE_PATTERN.matches(it) } ?: DEFAULT_TYPE
    }

    /** Trimmed and clipped display text with an ellipsis, or [fallback] when empty. */
    fun clip(value: String?, max: Int, fallback: String = ""): String {
        val trimmed = value?.trim().orEmpty()
        if (trimmed.isEmpty()) return fallback
        return if (trimmed.length <= max) trimmed else trimmed.take(max - 1) + "\u2026"
    }
}

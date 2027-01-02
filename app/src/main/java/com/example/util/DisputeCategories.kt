package com.example.util

/**
 * REM-027: the client's dispute vocabulary and the server's are different, and always were.
 *
 * `DisputeReason` (the client enum) says `QUALITY_ISSUE`, `NO_SHOW`, `INCOMPLETE_WORK`,
 * `OVERCHARGING`, `MISREPRESENTATION`, `SAFETY_CONCERN`, `OTHER`. `disputeWorkflow.DISPUTE_CATEGORIES`
 * says `quality`, `no_show`, `non_completion`, `overcharge`, `fraud`, `safety` — lowercase, a
 * different spelling in three cases, and no `OTHER` at all.
 *
 * The mismatch was invisible until filing moved through the server: before that the client wrote its
 * own string straight into Firestore and nothing compared the two vocabularies. The policy core now
 * validates the category, so every client reason would have been refused with "unknown dispute
 * category: QUALITY_ISSUE" — a sentence that tells the person nothing about their dispute.
 *
 * Two rules this object encodes:
 *
 *  * The mapping is TOTAL. Every client reason, and anything a future enum adds, resolves to a real
 *    server category. A `null` or passthrough would move the failure to the server, where the person
 *    filing cannot act on it.
 *  * The fallback is [NON_COMPLETION], not the closest-sounding one per caller. "Something was agreed
 *    and not delivered" is the widest statement that is still true of an unmapped reason; picking
 *    `fraud` for an unknown value would be an accusation this client invented.
 */
object DisputeCategories {
    const val NON_COMPLETION = "non_completion"
    const val QUALITY = "quality"
    const val NO_SHOW = "no_show"
    const val OVERCHARGE = "overcharge"
    const val FRAUD = "fraud"
    const val SAFETY = "safety"
    const val PARTIAL_COMPLETION = "partial_completion"
    const val DAMAGE = "damage"

    /**
     * The server's category for a client [com.example.data.db.DisputeReason] value.
     *
     * Case- and whitespace-insensitive, because the value crosses a JSON boundary where neither is
     * guaranteed. `MISREPRESENTATION` maps to `fraud`: a claim that work described in a different way
     * was delivered is, in the server's vocabulary, the fraud category, and it is a better fit than
     * `non_completion` for something that was delivered but misdescribed.
     */
    fun toServer(clientReason: String): String = when (clientReason.trim().uppercase()) {
        "QUALITY_ISSUE" -> QUALITY
        "NO_SHOW" -> NO_SHOW
        "INCOMPLETE_WORK" -> NON_COMPLETION
        "OVERCHARGING" -> OVERCHARGE
        "MISREPRESENTATION" -> FRAUD
        "SAFETY_CONCERN" -> SAFETY
        "PARTIAL_WORK" -> PARTIAL_COMPLETION
        "PROPERTY_DAMAGE" -> DAMAGE
        // OTHER is mapped explicitly rather than left to the fallback: the guard that compares the
        // two vocabularies treats an unmapped reason as a defect, and "it happens to land on the same
        // value as the else arm" is not a decision -- if the fallback ever changes, OTHER silently
        // changes with it.
        "OTHER" -> NON_COMPLETION
        else -> NON_COMPLETION
    }

    /** Every value the server accepts. Kept for the guard that compares it with `disputeWorkflow.ts`. */
    val SERVER_CATEGORIES: Set<String> =
        setOf(NON_COMPLETION, PARTIAL_COMPLETION, QUALITY, NO_SHOW, DAMAGE, OVERCHARGE, SAFETY, FRAUD)

    /**
     * Server categories no client reason reaches. Empty, and kept as a seam.
     *
     * This held `partial_completion` and `damage` until `PARTIAL_WORK` and `PROPERTY_DAMAGE` were added
     * to `DisputeReason`: until then an arbitrator could not be told "left half the wall unbuilt" as
     * distinct from "built nothing", or "broke the gate" as distinct from "the finish is poor". The
     * gap was recorded here rather than left silent, and closing it needed no Room migration (the
     * column is a String) and no new UI string (the selector renders the enum value).
     *
     * The set stays so a future server category can be declared unreachable on purpose instead of
     * being an oversight the guard cannot tell from one.
     */
    val CLIENT_UNREACHABLE: Set<String> = emptySet()
}

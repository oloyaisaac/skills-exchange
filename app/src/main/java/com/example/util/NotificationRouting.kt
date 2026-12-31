package com.example.util

/**
 * AUDIT FIX (M5 / B6): where tapping a notification of each type should
 * navigate. Pure mapping (no Android dependencies) so it can be unit-tested;
 * the side effects of opening the resolved target live in MainScreen, because
 * the destination sheets there are local `remember` state, not ViewModel state.
 *
 * AUDIT-R38 (Notifications): this mapping used to be a closed `when` over five
 * client-invented type strings, while the backend wrote eleven of its own. The
 * overlap was exactly one value (`VERIFICATION_DECISION`), so every
 * server-written payment, refund, payout, withdrawal and dispute notification
 * fell through to [NotificationTarget.NONE] — a tap that opened nothing.
 *
 * The resolution now goes through [NotificationVocabulary], which is the one
 * place that knows both vocabularies and is checked against the backend by
 * `scripts/check_notification_vocabulary.mjs`. Adding a backend type without
 * teaching the client where it goes fails that guard instead of shipping a
 * dead tap.
 */
enum class NotificationTarget {
    IDENTITY, // IdentityVerificationSheet — KYC decision
    WALLET, // EscrowWalletSheet — payment / escrow status
    TRUST_SAFETY, // TrustSafetySheet — disputes & SOS events
    QUOTE_COMPARISON, // Quote comparison sheet for the linked job
    PROVIDER_INBOX, // Caller-scoped public-provider requests and conversations
    NONE // No navigation target — fall back to mark-read only
}

object NotificationRouting {

    /**
     * The destination for a stored notification's `type`.
     *
     * Unknown types fall back to [NotificationTarget.NONE] rather than to a guess: a notification
     * whose meaning this build does not understand must not silently open an unrelated screen.
     */
    fun targetFor(type: String): NotificationTarget = when (type.trim().uppercase()) {
        // KYC / activation decisions live on the identity sheet.
        "VERIFICATION_DECISION", "ACTIVATED", "SUSPENDED" -> NotificationTarget.IDENTITY

        // Everything that moves or holds money lives on the wallet sheet. The backend writes
        // five of these and the client one, and before R38 only the client's was mapped.
        "PAYMENT_STATUS", "ESCROW_LOCKED", "PAYOUT_RELEASED", "PAYOUT_PENDING",
        "WITHDRAWAL_PENDING", "REFUND_COMPLETED", "REFUND_PARTIAL" -> NotificationTarget.WALLET

        // Disputes, safety reports and emergencies share the trust & safety sheet.
        "DISPUTE_UPDATE", "DISPUTE_RESOLVED", "DISPUTE_FILED", "SOS_EVENT", "SAFETY_REPORT" ->
            NotificationTarget.TRUST_SAFETY

        // Quote activity opens the comparison sheet for the linked job.
        "NEW_QUOTE", "QUOTE_ACCEPTED", "QUOTE_REJECTED" -> NotificationTarget.QUOTE_COMPARISON

        // Provider requests and contact messages open the current account's bounded inbox.
        "PUBLIC_PROVIDER_REQUEST", "PUBLIC_PROVIDER_REQUEST_UPDATE", "PUBLIC_PROVIDER_MESSAGE" ->
            NotificationTarget.PROVIDER_INBOX

        // TRAINING_REQUIREMENT deliberately has no destination yet: training is a destination
        // inside the worker flow that this screen does not own.
        "TRAINING_REQUIREMENT" -> NotificationTarget.NONE

        else -> NotificationTarget.NONE
    }

    /**
     * True when this build can route the type at all.
     *
     * Used by the drawer to tell "a notification you cannot act on" apart from "a notification
     * whose screen we could not open", which are different sentences to a user.
     */
    fun isRoutable(type: String): Boolean = targetFor(type) != NotificationTarget.NONE

    /**
     * True when the type is one this build has ever heard of.
     *
     * Distinct from [isRoutable]: `TRAINING_REQUIREMENT` is known but has no destination, whereas
     * a type absent from both vocabularies means the backend shipped something this build predates.
     */
    fun isKnown(type: String): Boolean = type.trim().uppercase() in NotificationVocabulary.ALL_TYPES
}

package com.example.data.remote

/**
 * GAP-010: one row of the reviewer's licence queue, as the server sends it.
 *
 * WHY THIS IS TOP-LEVEL AND NOT NESTED IN `FirebaseService`. The review sheet renders this type, and
 * it began as a nested class -- which meant the sheet could not be compiled without the whole
 * `FirebaseService` (Firestore, Room, the callable plumbing, coil). That put the sheet outside
 * `kotlin-check`, and the last screen that lived there shipped a reference to a `remember` state
 * declared in a different composable that no local check could see. A data class with no dependencies
 * is compilable in isolation, so the screen that uses it is too.
 *
 * The fields mirror the server's `LicenceQueueRow` (`functions/src/tradeLicensing.ts`) exactly.
 *
 * `awaitingDecision` and `expired` are the SERVER's judgement, carried verbatim. Recomputing them in
 * Compose from `status` and `expiresAt` would be a second copy of the rule, and a second copy
 * eventually disagrees with the first -- the disagreement appearing as an Approve button on a row the
 * server has already closed.
 */
data class LicenceQueueRow(
    val workerUid: String,
    val trade: String,
    val reference: String,
    val status: String,
    val submittedAt: Long,
    /**
     * The authority's expiry in epoch millis; 0 means the licence does not expire.
     *
     * 0 is a MEANING, not an absence. Both the Firestore quote rule and `decideLicensedQuote` read it
     * that way, and treating it as "expired" here would show every permanent licence as lapsed.
     */
    val expiresAt: Long,
    val awaitingDecision: Boolean,
    val expired: Boolean,
    val reviewNote: String
)

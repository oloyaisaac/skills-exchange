package com.example.data.pricing

import com.example.data.remote.ServerPricingResult

/**
 * GAP-026 / D-2026-11-24-48: testable pricing seam for the legacy Room-only quote helper.
 *
 * The connected production acceptance path calls `FirebaseService.respondToConnectedQuote`, whose
 * `respondToQuote` callable derives and commits the snapshot server-side. This interface is consumed
 * by `respondToQuoteInternal`, a compatibility helper with no production caller; its tests can inject
 * a fake without initializing Firebase Functions. Do not confuse this seam with the connected server
 * mutation path.
 *
 * IMPLEMENTATIONS MUST NOT FALL BACK. A [ServerPricingResult.Refused] is an answer, not an error to be
 * worked around -- a price the server did not produce is not a price. See `FirebasePriceSource`.
 */
interface PriceSource {
    /**
     * Ask for the authoritative price of [laborTotal] + [materialsSubtotal], both whole UGX.
     *
     * Suspends because a real implementation crosses the network. Never throws: a transport failure
     * is reported as [ServerPricingResult.Refused] with a sentence fit to show a user, so a caller has
     * exactly one branch to write -- and that branch is "do not price the job".
     */
    suspend fun price(laborTotal: Long, materialsSubtotal: Long): ServerPricingResult
}

package com.example.data.pricing

import com.example.data.remote.ServerPricingResult

/**
 * GAP-026 / D-2026-11-24-48: the one way anything in the app obtains a price.
 *
 * WHY THIS INTERFACE EXISTS. `requestPrice` is the only implementation of 5% + 5% on labour, and the
 * client must be able to obtain its answer from code that is not Firebase. Before this port the only
 * route to the server was `FirebaseService.priceJobQuote`, which calls
 * `FirebaseFunctions.getInstance()` -- so a unit test could not exercise acceptance at all without
 * initialising Firebase, and the acceptance path stayed on the local calculation because it was the
 * only one that could be tested.
 *
 * A port with a fake in tests is the standard remedy, and it is deliberately NOT a global test hook:
 * the repository takes this as a constructor parameter, so production wiring chooses the real
 * implementation once and a test chooses its own on the instance it builds. No static state, no
 * mutable singleton, and nothing in production code branches on whether it is under test.
 *
 * IMPLEMENTATIONS MUST NOT FALL BACK. A [ServerPricingResult.Refused] is an answer, not an error to be
 * worked around -- the whole point of the policy is that a price the server did not produce is not a
 * price. See `FirebasePriceSource`.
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

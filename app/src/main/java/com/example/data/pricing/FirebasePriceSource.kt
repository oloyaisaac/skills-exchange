package com.example.data.pricing

import com.example.data.remote.ServerPricingResult

/**
 * GAP-026: the `PriceSource` adapter over `FirebaseService.priceJobQuote` for the Room-only compatibility
 * helper and its tests. The connected production quote-acceptance route uses the `respondToQuote`
 * callable directly and derives its snapshot on the server.
 *
 * This adapter holds no cache, applies no retry, and never substitutes a local figure. A retry is
 * explicit at the call site, so "the price shown" cannot silently differ from the price requested.
 */
class FirebasePriceSource(
    private val callServer: suspend (Long, Long) -> ServerPricingResult
) : PriceSource {

    override suspend fun price(laborTotal: Long, materialsSubtotal: Long): ServerPricingResult =
        callServer(laborTotal, materialsSubtotal)
}

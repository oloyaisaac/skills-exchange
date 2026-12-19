package com.example.data.pricing

import com.example.data.remote.ServerPricingResult

/**
 * GAP-026: the production [PriceSource] -- a thin adapter over `FirebaseService.priceJobQuote`.
 *
 * It adds nothing. It holds no cache, applies no retry, and never substitutes a figure of its own,
 * because every one of those would be a place for the client to disagree with the server about money.
 * A retry is legitimate for a transport blip but the caller must ask again explicitly; hiding one here
 * would make "the price the user saw" differ from "the price that was requested".
 *
 * An adapter rather than moving the method: `FirebaseService` is a large, concrete class that many
 * call sites construct, so changing its shape to satisfy one collaborator would be a much wider edit
 * than this problem needs. The narrow seam is the interface; this class is the only place the two
 * meet.
 */
class FirebasePriceSource(
    private val callServer: suspend (Long, Long) -> ServerPricingResult
) : PriceSource {

    override suspend fun price(laborTotal: Long, materialsSubtotal: Long): ServerPricingResult =
        callServer(laborTotal, materialsSubtotal)
}

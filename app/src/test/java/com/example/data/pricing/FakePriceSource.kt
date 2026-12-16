package com.example.data.pricing

import com.example.data.remote.ServerPricing
import com.example.data.remote.ServerPricingResult

/**
 * GAP-026: a deterministic stand-in for the server's `priceJobQuote`, for unit tests.
 *
 * THIS IS A TEST DOUBLE, NOT A SECOND PRICING IMPLEMENTATION. It exists so acceptance can be exercised
 * without Firebase, and it computes the approved policy the same way `workerDeductedQuote.ts` does so
 * that a test's expected figures are the real ones. The distinction that keeps it honest:
 *
 *  * it lives in `src/test`, so production code cannot reach it;
 *  * it is only ever *supplied* to a constructor, so no production path can be switched into it;
 *  * `PricingPolicyParityTest` runs the same cases through the real backend module, so the two cannot
 *    drift silently -- the failure mode a hand-written double usually has.
 *
 * Two behaviours matter as much as the arithmetic:
 *
 *  * [refusing] answers [ServerPricingResult.Refused] every time. A test that uses it is asserting the
 *    important property -- that acceptance FAILS CLOSED when the server cannot price -- which is the
 *    behaviour the previous local calculation made impossible to test.
 *  * [recordedCalls] keeps what was asked for, so a test can assert the client sent labour and
 *    materials and NOT a rate. A payload carrying a rate would be a client deciding the fee.
 */
class FakePriceSource private constructor(
    private val refuseWith: String?,
    private val override: ServerPricing?
) : PriceSource {

    /** Every (labour, materials) pair the production code asked for, in order. */
    val recordedCalls = mutableListOf<Pair<Long, Long>>()

    override suspend fun price(laborTotal: Long, materialsSubtotal: Long): ServerPricingResult {
        recordedCalls += laborTotal to materialsSubtotal
        refuseWith?.let { return ServerPricingResult.Refused(it) }
        override?.let { return ServerPricingResult.Priced(it) }
        return ServerPricingResult.Priced(compute(laborTotal, materialsSubtotal))
    }

    companion object {
        /** The approved policy, so tests can construct expectations without hard-coding a rate. */
        fun compute(laborUgx: Long, materialsUgx: Long): ServerPricing {
            require(laborUgx > 0) { "labour must be positive, as the server requires" }
            require(materialsUgx >= 0) { "materials must be non-negative" }
            // Half-up once on the combined 10%, then split -- the same rule as the backend, so a
            // reversal and a charge of the same amount always agree.
            val total = laborUgx / 10 + if (laborUgx % 10 >= 5) 1 else 0
            val commission = total / 2
            val maintenance = total - commission
            return ServerPricing(
                policyVersion = "worker-deducted-v1",
                laborAmount = laborUgx,
                materialsAmount = materialsUgx,
                customerTotal = laborUgx + materialsUgx,
                customerPlatformFee = 0L,
                commissionAmount = commission,
                maintenanceAmount = maintenance,
                totalWorkerDeduction = total,
                workerGrossEarnings = laborUgx + materialsUgx,
                workerNetEarnings = laborUgx + materialsUgx - total,
            )
        }

        /** A source that prices correctly for any input the server would accept. */
        fun pricing(): FakePriceSource = FakePriceSource(refuseWith = null, override = null)

        /** A source that always refuses, with [reason] as the user-facing sentence. */
        fun refusing(reason: String = "The server could not price this job."): FakePriceSource =
            FakePriceSource(refuseWith = reason, override = null)

        /** A source that returns [pricing] verbatim, for asserting an exact breakdown the server sent. */
        fun returning(pricing: ServerPricing): FakePriceSource =
            FakePriceSource(refuseWith = null, override = pricing)
    }
}

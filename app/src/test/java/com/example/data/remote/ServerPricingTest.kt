package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * GAP-026: the client cannot price a job, and cannot silently substitute a price it made up.
 *
 * The approved policy (D-2026-11-24-48) makes the SERVER the pricing authority: 5% commission + 5%
 * maintenance on labour, no customer platform fee. `priceJobQuote` is that authority's only
 * implementation. This test pins the two things the client is allowed to do with its answer:
 *
 *  1. accept it only when the figures agree with each other, and
 *  2. refuse it entirely -- never fall back to a locally computed number -- when they do not.
 *
 * The payloads below are the server's real response shape (`functions/src/index.ts`,
 * `priceJobQuote`), so a rename on either side fails here rather than at runtime.
 */
class ServerPricingTest {

    /** The owner's worked example, as the callable returns it for 100,000 labour and no materials. */
    private fun hundredThousand() = mapOf(
        "policyVersion" to "worker-deducted-v1",
        "laborAmount" to 100_000,
        "materialsAmount" to 0,
        "customerTotal" to 100_000,
        "customerPlatformFee" to 0,
        "commissionBps" to 500,
        "maintenanceBps" to 500,
        "totalFeeBps" to 1000,
        "commissionAmount" to 5_000,
        "maintenanceAmount" to 5_000,
        "totalWorkerDeduction" to 10_000,
        "workerGrossEarnings" to 100_000,
        "workerNetEarnings" to 90_000,
    )

    @Test
    fun `the owner's worked example parses and matches the approved split`() {
        val pricing = ServerPricing.parse(hundredThousand())
        assertNotNull("100,000 labour with the server's own figures must parse", pricing)
        pricing!!
        assertEquals("customer pays labour only", 100_000L, pricing.customerTotal)
        assertEquals("no customer platform fee", 0L, pricing.customerPlatformFee)
        assertEquals("commission is 5% of labour", 5_000L, pricing.commissionAmount)
        assertEquals("maintenance is 5% of labour", 5_000L, pricing.maintenanceAmount)
        assertEquals("total deduction is 10% of labour", 10_000L, pricing.totalWorkerDeduction)
        assertEquals("worker receives the rest", 90_000L, pricing.workerNetEarnings)
        assertTrue(pricing.isSelfConsistent)
    }

    @Test
    fun `materials are reimbursed but never enter the fee base`() {
        // 100,000 labour + 50,000 materials: the customer total rises by the materials, and NEITHER
        // deduction moves. If a future server change folded materials into the base this would fail.
        val withMaterials = hundredThousand() + mapOf(
            "materialsAmount" to 50_000,
            "customerTotal" to 150_000,
            "workerGrossEarnings" to 150_000,
            "workerNetEarnings" to 140_000,
        )
        val pricing = ServerPricing.parse(withMaterials)
        assertNotNull(pricing)
        pricing!!
        assertEquals(150_000L, pricing.customerTotal)
        assertEquals("commission unchanged by materials", 5_000L, pricing.commissionAmount)
        assertEquals("maintenance unchanged by materials", 5_000L, pricing.maintenanceAmount)
        assertEquals("materials are reimbursed in full", 140_000L, pricing.workerNetEarnings)
    }

    @Test
    fun `a payload whose deductions do not add up is refused, not rounded`() {
        // The failure this exists for: a breakdown that shows the worker a net the ledger will not pay.
        val inconsistent = hundredThousand() + mapOf(
            "totalWorkerDeduction" to 9_000, // commission + maintenance is 10,000
        )
        assertNull("an inconsistent breakdown must not be shown", ServerPricing.parse(inconsistent))
    }

    @Test
    fun `a customer platform fee that is not zero is refused`() {
        // The customer must never be charged the fee. If one ever appears in a response, the client
        // refuses to display it rather than render a surcharge the policy forbids.
        val surcharged = hundredThousand() + mapOf(
            "customerPlatformFee" to 10_000,
            "customerTotal" to 110_000,
        )
        assertNull(ServerPricing.parse(surcharged))
    }

    @Test
    fun `a response missing any amount field is refused rather than defaulted to zero`() {
        // The bps fields are excluded deliberately: they are present in the server's response but are
        // NOT parsed into ServerPricing, because the client has no use for a rate and carrying one
        // would let a screen multiply again. See the rate-field test below.
        for (field in hundredThousand().keys.filterNot { it.endsWith("Bps") }) {
            val missing = hundredThousand().toMutableMap().apply { remove(field) }
            assertNull("removing '$field' must refuse the whole response", ServerPricing.parse(missing))
        }
    }

    @Test
    fun `a rate field neither helps nor changes the parse`() {
        val withoutRates = hundredThousand() - "commissionBps" - "maintenanceBps" - "totalFeeBps"
        assertEquals(
            "the absence of a rate must not change the figures",
            5_000L,
            ServerPricing.parse(withoutRates)?.commissionAmount
        )
    }

    @Test
    fun `a non-integer amount is refused`() {
        // `momoCollection` refuses a non-whole total, so a fractional one must never reach a screen.
        val fractional = hundredThousand() + mapOf("workerNetEarnings" to 90_000.5)
        assertNull(ServerPricing.parse(fractional))
    }

    @Test
    fun `a net that does not equal gross minus deductions is refused`() {
        val wrongNet = hundredThousand() + mapOf("workerNetEarnings" to 95_000)
        assertNull(ServerPricing.parse(wrongNet))
    }

    @Test
    fun `nothing at all parses to a refusal`() {
        assertNull("no response is not a zero price", ServerPricing.parse(null))
        assertNull(ServerPricing.parse("a string"))
        assertNull(ServerPricing.parse(emptyMap<String, Any>()))
    }

    @Test
    fun `the type exposes no rate constant a screen could price with`() {
        // A structural assertion, deliberately: the point of ServerPricing is that a caller can read
        // the split but cannot recompute it. If a bps field were ever added here, a screen could start
        // multiplying again -- which is the defect this class exists to make impossible.
        val fields = ServerPricing::class.java.declaredFields.map { it.name.lowercase() }
        for (forbidden in listOf("bps", "rate", "percent", "ratio")) {
            assertTrue(
                "ServerPricing must not carry a '$forbidden' field (found: $fields)",
                fields.none { it.contains(forbidden) }
            )
        }
    }
}

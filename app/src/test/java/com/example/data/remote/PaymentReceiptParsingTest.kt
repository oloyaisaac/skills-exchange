package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertNotNull
import org.junit.Test

class PaymentReceiptParsingTest {
    private fun receipt(overrides: Map<String, Any?> = emptyMap()): Map<String, Any?> = mapOf(
        "receiptId" to "rcpt_col_example",
        "receiptType" to "COLLECTION",
        "payerUid" to "payer_0001",
        "jobId" to "job_0001",
        "collectionTransactionId" to "collection_0001",
        "amountUgx" to 60_000L,
        "providerAmountUgx" to 60_000L,
        "platformFeeUgx" to 5_000L,
        "currency" to "UGX",
        "status" to "SUCCESSFUL",
        "reference" to "mtn_ref_0001",
        "provider" to "MTN_MOMO",
        "method" to "MTN_MOMO",
        "historyAtMillis" to 1_700_000_000_000L,
        "pricingStatus" to "VERIFIED",
        "escrowStatus" to "LOCKED",
        "refundId" to null,
        "parties" to mapOf("payerUid" to "payer_0001", "workerUid" to "worker_0001"),
        "pricingSnapshot" to mapOf("platformFeeUgx" to 5_000L),
    ) + overrides

    @Test
    fun `receipt parser exposes provider amount fee method and both parties`() {
        val parsed = parsePaymentReceipt(receipt())

        assertNotNull(parsed)
        assertEquals(60_000L, parsed!!.providerAmountUgx)
        assertEquals(5_000L, parsed.platformFeeUgx)
        assertEquals("MTN_MOMO", parsed.method)
        assertEquals("payer_0001", parsed.payerUid)
        assertEquals("worker_0001", parsed.workerUid)
    }

    @Test
    fun `older server receipt keeps history visible without inventing provider amount`() {
        // Prior server receipts had the verified fee only inside pricingSnapshot and no separate
        // providerAmountUgx/platformFeeUgx keys. Model absence rather than explicit null fields.
        val legacy = receipt().filterKeys { it != "providerAmountUgx" && it != "platformFeeUgx" }

        val parsed = parsePaymentReceipt(legacy)

        assertNotNull(parsed)
        assertNull(parsed!!.providerAmountUgx)
        assertEquals(5_000L, parsed.platformFeeUgx)
    }

    @Test
    fun `unverified fee is not shown even if a row carries a number`() {
        val parsed = parsePaymentReceipt(
            receipt(mapOf("pricingStatus" to "REQUIRES_RECONCILIATION", "platformFeeUgx" to 5_000L)),
        )

        assertNotNull(parsed)
        assertNull(parsed!!.platformFeeUgx)
    }

    @Test
    fun `receipt parser rejects parties that contradict the payer binding`() {
        val parsed = parsePaymentReceipt(
            receipt(mapOf("parties" to mapOf("payerUid" to "someone_else", "workerUid" to "worker_0001"))),
        )

        assertNull(parsed)
    }
}

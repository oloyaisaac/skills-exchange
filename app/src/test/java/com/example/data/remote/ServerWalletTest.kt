package com.example.data.remote

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * R08-P2-02: the client reads the server wallet, and a malformed response is refused instead of
 * being guessed at.
 *
 * The wallet used to exist only in Room; these tests pin the contract with the new `getWallet` /
 * `requestWalletCashout` / `getRefundStatus` callables, including the display-side rule that a
 * statement line (money the provider already paid out) is never counted as spendable.
 */
@RunWith(JUnit4::class)
class ServerWalletTest {

    private fun walletPayload(): Map<String, Any> = mapOf(
        "balanceUgx" to 25_000L,
        "availableUgx" to 25_000,
        "lifetimeEarnedUgx" to 120_000.0,
        "lifetimeWithdrawnUgx" to "95000",
        "payoutNumberMasked" to "+25677***567",
        "cashoutMinUgx" to 5_000L,
        "cashoutDailyLimitUgx" to 2_000_000L,
        "cashoutMaxPerDay" to 3L,
        "entries" to listOf(
            mapOf(
                "id" to "EARN-PAYOUT-job_1",
                "kind" to "EARNING",
                "amountUgx" to 120_000L,
                "direction" to "CREDIT",
                "description" to "Escrow released to your wallet",
                "createdAt" to 1_700_000_000_000L,
                "withdrawable" to false
            ),
            mapOf(
                "id" to "WD-req_1",
                "kind" to "RESERVE",
                "amountUgx" to 10_000L,
                "direction" to "DEBIT",
                "createdAt" to 1_700_000_100_000L,
                "withdrawable" to true
            )
        )
    )

    @Test
    fun `a wallet response is parsed without trusting the number types`() {
        val wallet = ServerWalletParser.parseWallet(walletPayload())!!

        assertEquals(25_000L, wallet.balanceUgx)
        assertEquals(25_000L, wallet.availableUgx)
        assertEquals(120_000L, wallet.lifetimeEarnedUgx)
        assertEquals(95_000L, wallet.lifetimeWithdrawnUgx)
        assertEquals("+25677***567", wallet.payoutNumberMasked)
        assertEquals(2_000_000L, wallet.cashoutDailyLimitUgx)
        assertEquals(3, wallet.cashoutMaxPerDay)
        assertEquals(2, wallet.entries.size)
    }

    @Test
    fun `a statement line is not spendable while a debit is negative`() {
        val wallet = ServerWalletParser.parseWallet(walletPayload())!!
        val earning = wallet.entries[0]
        val reserve = wallet.entries[1]

        assertEquals(120_000L, earning.amountUgx)
        assertTrue("the release is a statement line", !earning.withdrawable)
        assertEquals(120_000L, earning.signedAmountUgx)

        // JUnit4 takes the message FIRST; the previous order does not compile.
        assertEquals("a debit must render with a minus sign", -10_000L, reserve.signedAmountUgx)
        assertTrue("an explicit spendable flag remains visible", reserve.withdrawable)
    }

    @Test
    fun `a response that is not a wallet is refused`() {
        assertNull(ServerWalletParser.parseWallet(null))
        assertNull(ServerWalletParser.parseWallet("nonsense"))
        assertNull(ServerWalletParser.parseWallet(listOf(1, 2, 3)))

        assertNull(ServerWalletParser.parseWallet(emptyMap<String, Any>()))
    }

    @Test
    fun `wallet parser rejects missing corrupt fractional and unsafe amounts`() {
        for (bad in listOf<Any>(-1L, 1.5, Double.NaN, Double.POSITIVE_INFINITY, 9_007_199_254_740_992L, "invalid")) {
            assertNull(ServerWalletParser.parseWallet(walletPayload() + ("balanceUgx" to bad)))
        }
        assertNull(ServerWalletParser.parseWallet(walletPayload() - "availableUgx"))
        assertNull(ServerWalletParser.parseWallet(walletPayload() + ("availableUgx" to 25_001L)))
        assertNull(ServerWalletParser.parseWallet(walletPayload() + ("entries" to listOf(mapOf("id" to "bad")))))
        val entries = walletPayload()["entries"] as List<*>
        val first = entries.first() as Map<*, *>
        assertNull(ServerWalletParser.parseWallet(walletPayload() + ("entries" to listOf(first - "withdrawable"))))
    }

    @Test
    fun `server balance conversion rejects negative and overflowing amounts`() {
        assertEquals(12_300L, serverUgxToMinorOrNull(123))
        assertNull(serverUgxToMinorOrNull(-1))
        assertNull(serverUgxToMinorOrNull(Long.MAX_VALUE / 100L + 1))
    }

    @Test
    fun `a cashout response requires the withdrawal id`() {
        val parsed = ServerWalletParser.parseCashout(
            mapOf(
                "withdrawalId" to "WD-uid-req_1",
                "payoutRef" to "WD-uid-req_1",
                "status" to "PAYOUT_PENDING",
                "amountUgx" to 15_000L,
                "balanceUgx" to 10_000L,
                "message" to "UGX 15000 is on its way."
            )
        )!!
        assertEquals("WD-uid-req_1", parsed.withdrawalId)
        assertEquals("PAYOUT_PENDING", parsed.status)
        assertEquals(15_000L, parsed.amountUgx)
        assertEquals(10_000L, parsed.balanceUgx)

        assertNull(ServerWalletParser.parseCashout(mapOf("status" to "PAYOUT_PENDING")))
    }

    @Test
    fun `unverified refund responses never become a terminal outcome`() {
        for (status in listOf("SUCCESS", "FAILED", "PENDING", "RESERVED", "NEEDS_RECONCILIATION", "OTHER")) {
            val refund = ServerWalletParser.parseRefund(
                mapOf("refundRef" to "REFUND-1", "status" to status, "amount" to 20_000L,
                    "currency" to "UGX", "message" to "Confirmed by provider")
            )!!
            assertEquals("NEEDS_RECONCILIATION", refund.status)
            assertEquals(20_000L, refund.amountUgx)
            assertFalse(refund.isTerminal)
            assertTrue(refund.message.contains("do not assume"))
            assertFalse(refund.message.contains("Confirmed by provider"))
        }
        for (amount in listOf(null, 0L, -1L, 0.5, Double.NaN, Double.POSITIVE_INFINITY, 9_007_199_254_740_992.0)) {
            assertNull(ServerWalletParser.parseRefund(mapOf("refundRef" to "REFUND-1", "amount" to amount)))
        }
        assertNull(ServerWalletParser.parseRefund(mapOf("refundRef" to "REFUND-1", "amount" to 1L, "currency" to "USD")))
        assertNull(ServerWalletParser.parseRefund(mapOf("status" to "SUCCESS", "amount" to 1L)))
    }

    @Test
    fun `disabled cashout cancellation and refund lookup return failures without Firebase`() = runBlocking {
        // Default construction does not initialize Firebase; these calls must remain local refusals.
        val service = ServerWalletService()
        val failures = listOf(
            service.requestCashout(15_000, "request-1").exceptionOrNull(),
            service.cancelCashout("request-1").exceptionOrNull(),
            service.fetchRefundStatus("refund-1").exceptionOrNull()
        )
        for (failure in failures) {
            assertTrue(failure is ServerWalletException)
            assertEquals("FAILED_PRECONDITION", (failure as ServerWalletException).code)
        }
    }

    @Test
    fun `the wallet callables are registered with typed fields`() {
        assertEquals(
            mapOf("amountUgx" to 5_000L, "requestId" to "req_1234"),
            CallableContracts.payload("requestWalletCashout", "amountUgx" to 5_000L, "requestId" to "req_1234")
        )
        assertEquals(emptyMap<String, Any>(), CallableContracts.payload("getWallet"))
        assertEquals(
            mapOf("refundRef" to "REFUND-1"),
            CallableContracts.payload("getRefundStatus", "refundRef" to "REFUND-1")
        )

        try {
            CallableContracts.payload("requestWalletCashout", "amountUgx" to 5_000L)
            fail("requestId is required for idempotency")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("requestId"))
        }

        try {
            CallableContracts.payload("requestWalletCashout", "amountUgx" to 5_000L, "requestId" to "r", "balance" to 1)
            fail("a client cannot send a balance")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("balance"))
        }

        try {
            CallableContracts.payload("requestWalletCashout", "amountUgx" to "5000", "requestId" to "r")
            fail("the amount must be a number")
        } catch (error: CallableContractException) {
            assertTrue(error.message!!.contains("amountUgx"))
        }
    }
}

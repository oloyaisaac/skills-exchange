package com.example.ui.viewmodel

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

@RunWith(JUnit4::class)
class DisputeAppealDecisionFlightGuardTest {
    @Test
    fun `a slow old account request does not block another account decision`() {
        val guard = DisputeAppealDecisionFlightGuard()

        assertTrue(guard.tryAcquire("account_A"))
        assertTrue(guard.tryAcquire("account_B"))
        assertFalse("same-account duplicate is still blocked", guard.tryAcquire("account_B"))

        guard.release("account_A")

        assertFalse("releasing A must not clear B's in-flight guard", guard.tryAcquire("account_B"))
        guard.release("account_B")
        assertTrue(guard.tryAcquire("account_B"))
    }

    @Test
    fun `same account can retry only after its earlier request finishes`() {
        val guard = DisputeAppealDecisionFlightGuard()

        assertTrue(guard.tryAcquire("account_A"))
        assertFalse(guard.tryAcquire("account_A"))

        guard.release("account_A")

        assertTrue(guard.tryAcquire("account_A"))
    }
}

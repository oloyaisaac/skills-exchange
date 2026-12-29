package com.example.data.remote

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PublicProviderDirectoryFreshnessTest {
    @Test
    fun `only a fresh monotonic current-location fix can supply a public distance origin`() {
        val now = 300_000L
        assertTrue(isFreshPublicOriginFix(true, now, now))
        assertTrue(isFreshPublicOriginFix(true, now - PUBLIC_ORIGIN_FIX_MAX_AGE_MILLIS, now))
        assertFalse(isFreshPublicOriginFix(true, now - PUBLIC_ORIGIN_FIX_MAX_AGE_MILLIS - 1, now))
        assertFalse(isFreshPublicOriginFix(true, now + 1, now))
        assertFalse(isFreshPublicOriginFix(true, -1, now))
        assertFalse(isFreshPublicOriginFix(true, null, now))
        assertFalse(isFreshPublicOriginFix(false, now, now))
    }
}

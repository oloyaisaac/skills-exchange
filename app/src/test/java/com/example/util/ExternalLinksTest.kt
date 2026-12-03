package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * AUDIT-R34: the "Open in Google Maps" label under a place card was rendered with no click handler,
 * so it looked like a button and did nothing. Making it work means handing a URI to the platform's
 * intent resolver — and that URI is model grounding output relayed by `searchLocalPlaces`, not a
 * constant the app controls.
 *
 * These pin which links may be opened, and that everything else degrades to "no link offered".
 */
class ExternalLinksTest {

    @Test
    fun `a normal Google Maps https link is openable`() {
        assertTrue(ExternalLinks.isOpenableMapUri("https://maps.google.com/?q=Kampala"))
        assertTrue(ExternalLinks.isOpenableMapUri("https://www.google.com/maps/place/Shop"))
    }

    @Test
    fun `other schemes are refused`() {
        // Each of these would be handed straight to the intent resolver if the scheme were not checked.
        assertFalse(ExternalLinks.isOpenableMapUri("intent://scan/#Intent;scheme=zxing;end"))
        assertFalse(ExternalLinks.isOpenableMapUri("javascript:alert(1)"))
        assertFalse(ExternalLinks.isOpenableMapUri("file:///data/data/com.example/files/x"))
        assertFalse(ExternalLinks.isOpenableMapUri("tel:+256772198420"))
        assertFalse(ExternalLinks.isOpenableMapUri("http://maps.google.com/?q=Kampala"))
    }

    @Test
    fun `interior whitespace and control characters cannot smuggle a scheme past the check`() {
        // A newline in the MIDDLE of the value is the smuggling attempt: a naive prefix check accepts
        // the part before it while the platform resolver sees what follows.
        assertFalse(ExternalLinks.isOpenableMapUri("https://ok.example\nintent://evil"))
        assertFalse(ExternalLinks.isOpenableMapUri("https://ok.example intent://evil"))
    }

    @Test
    fun `surrounding whitespace is trimmed, not rejected`() {
        // A value copied out of a response often carries padding; trimming it is the friendly and
        // still-safe outcome, since the scheme and host are re-checked after the trim.
        assertTrue(ExternalLinks.isOpenableMapUri(" https://maps.google.com "))
        assertTrue(ExternalLinks.isOpenableMapUri("https://ok.example\t"))
    }

    @Test
    fun `a host is required and credentials in the authority are refused`() {
        assertFalse(ExternalLinks.isOpenableMapUri("https://"))
        assertFalse(ExternalLinks.isOpenableMapUri("https:///path/only"))
        // Reads as Google to a human, resolves to evil.example.
        assertFalse(ExternalLinks.isOpenableMapUri("https://accounts.google.com@evil.example/x"))
    }

    @Test
    fun `blank and scheme-relative values are not links`() {
        assertFalse(ExternalLinks.isOpenableMapUri(null))
        assertFalse(ExternalLinks.isOpenableMapUri(""))
        assertFalse(ExternalLinks.isOpenableMapUri("   "))
        assertFalse(ExternalLinks.isOpenableMapUri("//evil.example/x"))
        assertFalse(ExternalLinks.isOpenableMapUri("/maps/place/Shop"))
    }

    @Test
    fun `openableMapUri returns the trimmed value or null`() {
        assertEquals("https://maps.google.com/?q=K", ExternalLinks.openableMapUri(" https://maps.google.com/?q=K "))
        assertNull(ExternalLinks.openableMapUri("intent://scan"))
        assertNull(ExternalLinks.openableMapUri(null))
    }
}

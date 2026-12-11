package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * REM-073: removing `CALL_PHONE` is only safe if dialling still works through `ACTION_DIAL`.
 *
 * The permission's real risk is not the store listing, it is a `tel:` URI built from a value that was
 * never validated. `ACTION_DIAL` cannot place a call, but a URI carrying `;` or `,` dials a second
 * number or an extension -- so the validation is the security boundary, not the intent.
 */
class DialIntentTest {

    @Test
    fun `a plain local number is dialable`() {
        assertEquals("tel:0772198420", DialIntent.dialUri("0772198420"))
    }

    @Test
    fun `an international number keeps its plus`() {
        assertEquals("tel:+256772198420", DialIntent.dialUri("+256 772 198 420"))
    }

    @Test
    fun `readability separators are removed`() {
        assertEquals("tel:0772198420", DialIntent.dialUri("0772-198-420"))
        assertEquals("tel:0772198420", DialIntent.dialUri("(0772) 198 420"))
        assertEquals("tel:0772198420", DialIntent.dialUri("  0772 198 420  "))
    }

    @Test
    fun `emergency short codes are dialable`() {
        // The whole point of a safety affordance is that it works for the numbers people actually ring.
        assertEquals("tel:999", DialIntent.dialUri("999"))
        assertEquals("tel:112", DialIntent.dialUri("112"))
    }

    @Test
    fun `a pause or wait character is refused, not dialled`() {
        // `,` is a dial pause and `;` a wait; both can reach a second number or an extension. A value
        // carrying either is not a number this app will put in front of the user.
        assertNull(DialIntent.dialUri("0772198420,1234"))
        assertNull(DialIntent.dialUri("0772198420;1"))
    }

    @Test
    fun `letters and markup are refused`() {
        assertNull(DialIntent.dialUri("call me"))
        assertNull(DialIntent.dialUri("#123"))
        assertNull(DialIntent.dialUri("*100#"))
    }

    @Test
    fun `an already-prefixed tel URI is refused rather than doubled`() {
        // Someone will pass `tel:+256...` in. Accepting it yields `tel:tel:+256...`, which never opens.
        assertNull(DialIntent.dialUri("tel:+256772198420"))
    }

    @Test
    fun `blank and null are refused`() {
        assertNull(DialIntent.dialUri(null))
        assertNull(DialIntent.dialUri(""))
        assertNull(DialIntent.dialUri("   "))
    }

    @Test
    fun `too few digits are refused but three is enough`() {
        assertNull(DialIntent.dialUri("12"))
        assertEquals("tel:112", DialIntent.dialUri("112"))
    }

    @Test
    fun `a number longer than E164 allows is refused`() {
        assertNull(DialIntent.dialUri("1".repeat(16)))
        assertEquals("tel:" + "1".repeat(15), DialIntent.dialUri("1".repeat(15)))
    }

    @Test
    fun `a lone plus is refused`() {
        assertNull(DialIntent.dialUri("+"))
        assertNull(DialIntent.dialUri("+   "))
    }

    @Test
    fun `the emergency number the panic screen actually uses is dialable`() {
        // Pins the real constant, not a copy of it. A typo in `EMERGENCY_NUMBER` must fail here rather
        // than at the moment somebody presses the button under stress.
        assertEquals("tel:999", DialIntent.dialUri(com.example.ui.components.EMERGENCY_NUMBER))
    }

    @Test
    fun `the URI never contains a space`() {
        // A leading `+` percent-encoding by hand is the classic way `+256` becomes ` 256`.
        val uri = DialIntent.dialUri("+256 772 198 420")
        assertEquals(false, uri!!.contains(" "))
        assertEquals(false, uri.contains("%20"))
    }
}

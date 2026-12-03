package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import com.example.util.GuarantorDraft.Entry

/**
 * REM-054: the guarantor draft must survive the process recreation that `remember` does not.
 *
 * `rememberSaveable` round-trips a value through the saved-instance bundle, so the codec is the part
 * that can silently lose data. Everything here is a property of the round trip, which is why it is
 * testable without a device.
 */
class GuarantorDraftTest {

    private fun full() = GuarantorDraft.Draft(
        currentStep = 2,
        first = Entry(
            fullName = "Aisha Nakato",
            phoneNumber = "+256 772 198 420",
            relationship = "Sister",
            district = "Kampala Central",
            idFrontUri = "content://media/external/images/1",
            idBackUri = "content://media/external/images/2"
        ),
        second = Entry(
            fullName = "Joseph Okello",
            phoneNumber = "0700111222",
            relationship = "Neighbour",
            district = "Nakawa",
            idFrontUri = "content://media/external/images/3",
            idBackUri = "content://media/external/images/4"
        )
    )

    @Test
    fun `a full draft survives the round trip`() {
        val draft = full()
        assertEquals(draft, GuarantorDraft.decode(GuarantorDraft.encode(draft)))
    }

    @Test
    fun `a blank draft survives the round trip`() {
        // The common case: the form opens, the user has typed nothing, and the screen rotates.
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode(GuarantorDraft.encode(GuarantorDraft.Draft())))
    }

    @Test
    fun `the current step is preserved`() {
        // Losing the step is the most visible failure: the user is dropped back to guarantor one after
        // filling in both.
        assertEquals(2, GuarantorDraft.decode(GuarantorDraft.encode(full())).currentStep)
        assertEquals(1, GuarantorDraft.decode(GuarantorDraft.encode(GuarantorDraft.Draft(currentStep = 1))).currentStep)
    }

    @Test
    fun `the two guarantors do not swap places`() {
        val restored = GuarantorDraft.decode(GuarantorDraft.encode(full()))
        assertEquals("Aisha Nakato", restored.first.fullName)
        assertEquals("Joseph Okello", restored.second.fullName)
    }

    @Test
    fun `every field round-trips, not just the names`() {
        val restored = GuarantorDraft.decode(GuarantorDraft.encode(full()))
        assertEquals("+256 772 198 420", restored.first.phoneNumber)
        assertEquals("Neighbour", restored.second.relationship)
        assertEquals("Nakawa", restored.second.district)
        // The photo URIs matter most: they are the one field the user cannot retype.
        assertEquals("content://media/external/images/1", restored.first.idFrontUri)
        assertEquals("content://media/external/images/4", restored.second.idBackUri)
    }

    @Test
    fun `a value containing the field separator cannot forge a boundary`() {
        // Without stripping, this would decode as a name plus a stray district and shift every later
        // field by one — the classic delimiter-injection data loss.
        val hostile = GuarantorDraft.Draft(
            first = Entry(fullName = "Aisha\u001FSister", district = "Kampala Central")
        )
        val restored = GuarantorDraft.decode(GuarantorDraft.encode(hostile))
        assertEquals("AishaSister", restored.first.fullName)
        assertEquals("Kampala Central", restored.first.district)
        // The second guarantor is untouched: a forged boundary must not shift data into another record.
        assertEquals("", restored.second.fullName)
    }

    @Test
    fun `a value containing the record separator cannot forge a record`() {
        val hostile = GuarantorDraft.Draft(
            first = Entry(fullName = "Aisha\u001EJoseph"),
            second = Entry(fullName = "Real")
        )
        val restored = GuarantorDraft.decode(GuarantorDraft.encode(hostile))
        assertEquals("AishaJoseph", restored.first.fullName)
        assertEquals("Real", restored.second.fullName)
    }

    @Test
    fun `newlines and tabs are preserved, because they are content`() {
        // These are not separators here; a pasted address with a line break must not be silently
        // rewritten, and only the two control characters used as separators are stripped.
        val draft = GuarantorDraft.Draft(first = Entry(relationship = "Sister\nElder\tSibling"))
        assertEquals("Sister\nElder\tSibling", GuarantorDraft.decode(GuarantorDraft.encode(draft)).first.relationship)
    }

    @Test
    fun `an empty trailing field survives`() {
        // The photo URIs start empty and are the last two fields. A codec that drops trailing empties
        // would decode a failed count and blank the form on rotation.
        val draft = GuarantorDraft.Draft(first = Entry(fullName = "Aisha"))
        val restored = GuarantorDraft.decode(GuarantorDraft.encode(draft))
        assertEquals("Aisha", restored.first.fullName)
        assertEquals("", restored.first.idBackUri)
    }

    @Test
    fun `a malformed bundle yields a blank draft instead of throwing`() {
        // This runs during composition from a bundle left by a previous process. Crashing here is a
        // crash on open after an OS-initiated kill.
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode(null))
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode(""))
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode("garbage"))
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode("1\u001F2\u001F3"))
        // Right shape, wrong field counts.
        assertEquals(GuarantorDraft.Draft(), GuarantorDraft.decode("1\u001Fa\u001Eb\u001Fc"))
    }

    @Test
    fun `a step outside the form's range is clamped rather than trusted`() {
        // A bundle from a newer version, or a corrupted value, must not put the form on a step that
        // does not exist.
        val encoded = GuarantorDraft.encode(GuarantorDraft.Draft(currentStep = 9))
        assertEquals(2, GuarantorDraft.decode(encoded).currentStep)
        val zero = GuarantorDraft.encode(GuarantorDraft.Draft(currentStep = 0))
        assertEquals(1, GuarantorDraft.decode(zero).currentStep)
    }

    @Test
    fun `the encoding is stable for the same draft`() {
        // `rememberSaveable` re-encodes on every save; an unstable encoding would fight the bundle.
        assertEquals(GuarantorDraft.encode(full()), GuarantorDraft.encode(full()))
    }

    @Test
    fun `different drafts do not encode alike`() {
        val a = GuarantorDraft.Draft(first = Entry(fullName = "Aisha"))
        val b = GuarantorDraft.Draft(first = Entry(fullName = "Joseph"))
        assertNotEquals(GuarantorDraft.encode(a), GuarantorDraft.encode(b))
    }
}

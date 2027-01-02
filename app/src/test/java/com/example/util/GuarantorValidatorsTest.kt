package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * REG-002 unit coverage for [GuarantorValidators] — the two-guarantor + group-photograph
 * rule set the guarantor sheet and the repository both enforce.
 *
 * Pure-JVM tests (no Android framework), mirroring [ProfileValidatorsTest].
 */
@RunWith(JUnit4::class)
class GuarantorValidatorsTest {

    private fun guarantor(
        name: String = "Amina Nakato",
        nin: String = "CM31019880042E",
        phone: String = "+256 772 198 420",
        relationship: String = "Community Leader",
        district: String = "Wakiso",
        consent: Boolean = true,
        photo: String = "users/w1/guarantors/guarantor_1.jpg",
        withWorker: String = "users/w1/guarantors/with_worker_1.jpg"
    ) = GuarantorInput(
        fullName = name,
        nationalIdNumber = nin,
        phoneNumber = phone,
        relationship = relationship,
        district = district,
        consentProvided = consent,
        guarantorPhotoPath = photo,
        workerWithGuarantorPhotoPath = withWorker
    )

    private fun second(
        name: String = "Ivan Mugisha",
        phone: String = "+256 701 555 322"
    ) = guarantor(name = name, nin = "CM44209770118F", phone = phone)

    private val groupPhoto = "users/w1/guarantors/group_1.jpg"

    private fun setOfTwo(first: GuarantorInput = guarantor(), second: GuarantorInput = second()) =
        listOf(first, second)

    // --- happy path ---

    @Test
    fun `complete set of two guarantors plus group photo is accepted`() {
        assertNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    // --- count ---

    @Test
    fun `one guarantor is rejected`() {
        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = listOf(guarantor()),
            workerPrimaryPhone = "+256 758 000 111",
            groupPhotoPath = groupPhoto
        )
        assertEquals("Provide exactly two guarantors.", blocker)
    }

    @Test
    fun `three guarantors are rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = listOf(guarantor(), second(), second(name = "Peter Okello", phone = "+256 700 111 999")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    // --- identity rules ---

    @Test
    fun `worker cannot stand as their own guarantor`() {
        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = setOfTwo(first = guarantor(phone = "+256758000111")),
            workerPrimaryPhone = "+256 758 000 111",
            groupPhotoPath = groupPhoto
        )
        assertNotNull(blocker)
    }

    @Test
    fun `the two guarantors must be two different people`() {
        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = setOfTwo(second = second(name = "amina nakato", phone = "+256 772 198 420")),
            workerPrimaryPhone = "+256 758 000 111",
            groupPhotoPath = groupPhoto
        )
        assertEquals("Guarantor 1 and Guarantor 2 must be two different people.", blocker)
    }

    @Test
    fun `same phone reused for both guarantors is rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(second = second(name = "Someone Else", phone = "+256 772 198 420")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `the same NIN entered twice is rejected`() {
        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = setOfTwo(
                second = guarantor(name = "Ivan Mugisha", nin = "CM31019880042E", phone = "+256 701 555 322")
            ),
            workerPrimaryPhone = "+256 758 000 111",
            groupPhotoPath = groupPhoto
        )
        assertEquals("Guarantor 1 and Guarantor 2 must have different NIN numbers.", blocker)
    }

    @Test
    fun `a duplicate NIN is detected even when typed with different spacing or case`() {
        val blocker = GuarantorValidators.validateGuarantorSet(
            guarantors = setOfTwo(
                second = guarantor(name = "Ivan Mugisha", nin = " cm3101988 0042e ", phone = "+256 701 555 322")
            ),
            workerPrimaryPhone = "+256 758 000 111",
            groupPhotoPath = groupPhoto
        )
        assertEquals("Guarantor 1 and Guarantor 2 must have different NIN numbers.", blocker)
    }

    // --- required fields & formats ---

    @Test
    fun `missing full name is rejected`() {
        assertEquals(
            "Enter guarantor 1's full name (letters, spaces, hyphens or apostrophes).",
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(name = "   ")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `missing NIN is rejected`() {
        assertEquals(
            "Enter the guarantor's NIN number.",
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(nin = "")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `missing contact number is rejected`() {
        assertEquals(
            "Enter a valid contact number for guarantor 1 (9-15 digits).",
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(phone = "")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `malformed contact number is rejected`() {
        assertEquals(
            "Enter a valid contact number for guarantor 1 (9-15 digits).",
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(phone = "07ABC123")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    // --- photographs ---

    @Test
    fun `missing guarantor photograph is rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(photo = "")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `missing worker-and-guarantor photograph is rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(withWorker = "")),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `missing group photograph is rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = ""
            )
        )
    }

    // --- consent & identifier hygiene ---

    @Test
    fun `guarantor without recorded consent is rejected`() {
        assertNotNull(
            GuarantorValidators.validateGuarantorSet(
                guarantors = setOfTwo(first = guarantor(consent = false)),
                workerPrimaryPhone = "+256 758 000 111",
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `too-short NIN is rejected`() {
        assertNotNull(GuarantorValidators.validateNationalIdNumber("CM31"))
    }

    @Test
    fun `well formed NIN passes the structural check`() {
        assertNull(GuarantorValidators.validateNationalIdNumber("CM31019880042E"))
    }

    @Test
    fun `name with payload characters is rejected`() {
        assertFalse(GuarantorValidators.isValidName("Amina;<script>"))
    }

    // --- authorization guards ---

    @Test
    fun `anonymous session may not file guarantors`() {
        assertEquals(
            "Sign in before submitting guarantors.",
            GuarantorValidators.submissionBlocker(
                isAuthenticated = false,
                isWorker = true,
                workerPrimaryPhone = "+256 758 000 111",
                guarantors = setOfTwo(),
                groupPhotoPath = groupPhoto
            )
        )
    }

    @Test
    fun `client account may not file guarantors`() {
        assertEquals(
            "Guarantor verification is only available for worker accounts.",
            GuarantorValidators.submissionBlocker(
                isAuthenticated = true,
                isWorker = false,
                workerPrimaryPhone = "+256 758 000 111",
                guarantors = setOfTwo(),
                groupPhotoPath = groupPhoto
            )
        )
    }

    // --- storage & logging helpers ---

    @Test
    fun `only the three known photo purposes are allowed`() {
        assertEquals(
            setOf("guarantor", "with_worker", "group"),
            GuarantorValidators.PHOTO_SLOTS
        )
    }

    @Test
    fun `guarantor id is deterministic so re-submission replaces the row`() {
        assertEquals(
            GuarantorValidators.guarantorId("w1", "0772 198 420"),
            GuarantorValidators.guarantorId("w1", "0772198420")
        )
    }

    @Test
    fun `identifiers are masked and scrubbed`() {
        val nin = "CM31019880042E"
        val masked = GuarantorValidators.maskIdentifier(nin)
        assertEquals(nin.length, masked.length)
        assertEquals("2E", masked.takeLast(2))
        assertFalse(GuarantorValidators.scrubIdentifiers("NIN CM31019880042E rejected").contains("31019880042"))
    }

    /**
     * The 5+ consecutive-digit rule alone lets a grouped number straight through: `+256 772 198 420`
     * is four runs of three. This is asserted at the root helper rather than only at the crash-report
     * caller, because the two original call sites never had the workaround that fixed it elsewhere.
     */
    @Test
    fun `grouped phone numbers are scrubbed at the root`() {
        val formats = listOf(
            "+256 772 198 420 refused",
            "0772 198 420",
            "256-772-198-420",
            "reach me on 0772 198 420 please"
        )
        for (format in formats) {
            val scrubbed = GuarantorValidators.scrubIdentifiers(format)
            assertFalse(
                "digits survived scrubbing of \"$format\": $scrubbed",
                Regex("\\d{3,}").containsMatchIn(scrubbed)
            )
        }
    }

    @Test
    fun `scrubbing keeps the words that make a failure diagnosable`() {
        val scrubbed = GuarantorValidators.scrubIdentifiers("NIN CM31019880042E rejected")
        assertTrue("the field name survives", scrubbed.contains("NIN"))
        assertTrue("the reason survives", scrubbed.contains("rejected"))
    }
}


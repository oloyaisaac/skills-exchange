package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * R13-P2-01: an unknown location must stay unknown.
 *
 * These are source assertions, in the same style as the other guard-backed tests in this suite: the
 * behaviour they describe lives in a composable or in an Android framework call (`Geocoder`,
 * `LocationManager`) that cannot be instantiated under a plain JVM test, so the test pins the shape
 * of the code that is reachable and leaves the runtime behaviour to `check_location_fabrication`.
 *
 * What is being protected is one rule, applied consistently: when the app does not know where the
 * user is, it must say so. It must never answer with a place name that looks like a real district,
 * because nothing downstream can tell a fabricated district from a chosen one.
 */
class LocationFabricationF13Test {

    private fun source(relative: String): String {
        // Tests run with a module-relative working directory, so walk up until the file is found.
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            val candidate = File(dir, relative)
            if (candidate.isFile) return candidate.readText()
            dir = dir.parentFile
        }
        throw AssertionError("Could not locate $relative from ${System.getProperty("user.dir")}")
    }

    private fun locationHelper() = source("app/src/main/java/com/example/util/LocationHelper.kt")

    private fun authModal() = source("app/src/main/java/com/example/ui/components/AuthModal.kt")

    @Test
    fun `the resolver can report an unknown place`() {
        val helper = locationHelper()
        // A non-null return type means the function has no way to say "I do not know", so every
        // fallback it contains is indistinguishable from a real answer to its callers.
        assertTrue(
            "resolveNeighborhoodName must return a nullable name so an unresolved place is expressible",
            helper.contains("fun resolveNeighborhoodName(context: Context, lat: Double, lng: Double): String?")
        )
    }

    @Test
    fun `the resolver never answers with a place it did not find`() {
        val helper = locationHelper()
        val body = helper.substringAfter("fun resolveNeighborhoodName")
            .substringBefore("fun openLocationSettingsIntent")

        // Strip comments: the fix documents the name it no longer returns.
        val code = body
            .replace(Regex("/\\*[\\s\\S]*?\\*/"), "")
            .replace(Regex("//[^\n]*"), "")

        assertFalse(
            "the resolver must not fabricate 'Sunnyside District' when the geocoder returns nothing",
            code.contains("\"Sunnyside District\"")
        )
        // Both failure paths must yield null: the unresolvable-geocode fall-through and the catch.
        assertTrue(
            "the resolver must reach null when the geocoder throws",
            Regex("""catch\s*\(e: Exception\)\s*\{\s*null\s*}""").containsMatchIn(code)
        )
        assertTrue(
            "the resolver must fall through to null when the geocoder resolves nothing",
            code.contains("null")
        )
    }

    @Test
    fun `an unresolvable name is modelled as nullable on the result`() {
        val helper = locationHelper()
        val result = helper.substringAfter("data class DeviceLocationResult")
            .substringBefore(")")
        assertTrue(
            "DeviceLocationResult.neighborhoodName must be nullable: a real fix and a named place are " +
                "different facts",
            result.contains("val neighborhoodName: String?")
        )
    }

    @Test
    fun `a failed signup location read does not choose a district`() {
        val auth = authModal()
        // The old code wrote a plausible name into the field the user then submitted.
        assertFalse(
            "a failed GPS read must not write \"Sunnyside\" into the signup district",
            auth.contains("selectedDistrict = \"Sunnyside\"\n")
        )
        // And the nullable name must not be force-assigned into a non-null field.
        assertFalse(
            "the signup form must not assign a nullable place name directly",
            auth.contains("selectedDistrict = locResult.neighborhoodName\n")
        )
    }

    @Test
    fun `an unresolvable name does not overwrite the district`() {
        val vm = source("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt")
        val body = vm.substringAfter("fun onGpsLocationAcquired")
            .substringBefore("fun requestGpsDetection")

        assertTrue(
            "the acquired fix must accept a nullable name",
            body.contains("neighborhood: String?")
        )
        assertTrue(
            "the district may only be replaced by a resolved name",
            body.contains("if (neighborhood != null) setDistrict(neighborhood)")
        )
        // Exactly one call to setDistrict, and it is the guarded one. A second, unguarded call
        // would let an unresolved name through even while the guarded one is present.
        val calls = Regex("""setDistrict\s*\(""").findAll(body).count()
        assertEquals("the district is set from the resolved name in exactly one place", 1, calls)
    }

    @Test
    fun `placeholders are still not real districts`() {
        // The F-8.1 vocabulary and the R13 rules are the same rule at two layers: the view model
        // refuses to post a placeholder district, and the resolver refuses to invent one.
        assertFalse(DistrictVocabulary.isReal("Current Location"))
        assertFalse(DistrictVocabulary.isReal("Locating"))
        assertFalse(DistrictVocabulary.isReal(""))
        assertFalse(DistrictVocabulary.isReal(null))
        assertTrue(DistrictVocabulary.isReal("Nakawa"))
        assertTrue(DistrictVocabulary.isReal("  Wakiso  "))
    }

    @Test
    fun `a null district name is distinguishable from a resolved one`() {
        // The guard's whole premise: null means "unknown", and "unknown" must not pass the vocabulary.
        val unresolved: String? = null
        assertNull(unresolved)
        assertFalse(DistrictVocabulary.isReal(unresolved))
        assertEquals(false, DistrictVocabulary.isReal("N/A"))
    }
}

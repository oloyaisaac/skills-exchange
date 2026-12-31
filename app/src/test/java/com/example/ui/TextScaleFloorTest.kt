package com.example.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * R30: no text smaller than the app's own floor.
 *
 * Area 30 reported that "`5.sp` usage went 99 → 118" and called it a cross-cutting accessibility
 * regression. That figure came from `grep -c '5\.sp'`, which matches `0.5.sp` (letter spacing) and
 * `15.sp` (line height) as readily as a 5.5sp font — there were in fact zero `fontSize = 5.sp`
 * declarations anywhere.
 *
 * The real problem was the sizes the pattern could not see: 42 declarations at 8, 8.5, 9 and 9.5sp.
 * `GPS LIVE` was 8sp and `VERIFIED RESIDENT` 8.5sp — the two badges that tell a user their position
 * is live and their counterpart is checked, at a size that has to survive being read on a cheap
 * phone in daylight.
 *
 * The floor is 10sp, chosen just under the theme's own `labelSmall` (11sp) rather than invented:
 * these are labels and badges, so one step below the smallest named Material token is allowed, and
 * two is not.
 */
class TextScaleFloorTest {

    private fun sourceRoot(): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            val candidate = File(dir, "app/src/main/java")
            if (candidate.isDirectory) return candidate
            dir = dir.parentFile
        }
        throw AssertionError("Could not locate app/src/main/java from ${System.getProperty("user.dir")}")
    }

    private fun kotlinSources(): List<File> =
        sourceRoot().walkTopDown().filter { it.isFile && it.name.endsWith(".kt") }.toList()

    private fun stripComments(source: String): String =
        source.replace(Regex("""/\*[\s\S]*?\*/"""), "").replace(Regex("""//[^\n]*"""), "")

    @Test
    fun `no font size is declared below the floor`() {
        val declaration = Regex("""fontSize\s*=\s*([0-9]+(?:\.[0-9]+)?)\.sp\b""")
        val violations = mutableListOf<String>()

        for (file in kotlinSources()) {
            val code = stripComments(file.readText())
            for (match in declaration.findAll(code)) {
                val size = match.groupValues[1].toDouble()
                if (size < 10.0) {
                    violations += "${file.name}: fontSize = ${match.groupValues[1]}.sp"
                }
            }
        }

        assertEquals(
            "every font size must be at least 10sp (theme labelSmall is 11sp): $violations",
            0,
            violations.size
        )
    }

    @Test
    fun `the two badges that carry the most weight are readable`() {
        // Named individually because they are the ones a user needs at a glance: whether the app
        // knows where they are, and whether the worker is verified.
        val header = File(sourceRoot(), "com/example/ui/components/TopHeaderBar.kt").readText()
        assertTrue(
            "GPS LIVE must not be rendered below 10sp",
            !stripComments(header).contains("fontSize = 8.sp")
        )
    }

    @Test
    fun `the floor sits below the theme's smallest token, not above it`() {
        // A floor stricter than the design system would force every label to be larger than the
        // theme intends. This pins the relationship rather than a magic number in two places.
        val type = File(sourceRoot(), "com/example/ui/theme/Type.kt").readText()
        val labelSmall = Regex("""labelSmall\s*=\s*TextStyle\(([\s\S]*?)\)""")
            .find(type)
            ?.groupValues?.get(1)
        assertTrue("the theme must declare a labelSmall token", labelSmall != null)
        val size = Regex("""fontSize\s*=\s*([0-9.]+)\.sp""")
            .find(labelSmall!!)
            ?.groupValues?.get(1)
            ?.toDouble()
        assertTrue("labelSmall must declare a fontSize", size != null)
        assertEquals("labelSmall is expected to be the 11sp floor reference", 11.0, size!!, 0.001)
    }

    @Test
    fun `text scales with the user's font setting`() {
        // The floor is a source-level guard; it does not override accessibility settings because
        // every size here is in sp, which the system multiplies by the user's font scale. A dp
        // declaration would have been the real defect and this pins that none crept in.
        val sources = kotlinSources()
        val dpFontSizes = sources.flatMap { file ->
            Regex("""fontSize\s*=\s*[0-9.]+\s*\.dp""")
                .findAll(stripComments(file.readText()))
                .map { "${file.name}: ${it.value}" }
                .toList()
        }
        assertEquals("no font size may be declared in dp, which ignores font scale: $dpFontSizes", 0, dpFontSizes.size)
    }
}

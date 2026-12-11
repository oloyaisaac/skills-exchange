package com.example.util

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Requirement 50: the general-purpose user data export is REMOVED, and this test is what keeps it removed.
 *
 * The old test in this file asserted the contents of `generateBackupJson` — that the scope note named
 * what was absent, that legacy REAL amounts carried honest names, that a seeded placeholder MoMo number
 * did not travel. Those were good assertions about a feature that should not exist. Keeping them would
 * have kept the feature alive: a passing test suite is the strongest argument anyone can make for
 * restoring a deleted button ("the tests still cover it").
 *
 * So the assertions are inverted. They now fail if the export comes back.
 */
class DataBackupExportRemovalTest {

    private fun source(path: String): String = File(path).readText()

    private val helper = "src/main/java/com/example/util/DataBackupHelper.kt"

    @Test
    fun `the local catalogue export functions are gone, not merely uncalled`() {
        // A file that still compiles these functions still has the endpoint, whatever the UI does.
        val text = source(helper)
        val code = text.lines().filterNot { it.trimStart().startsWith("//") }.joinToString("\n")
        assertFalse(
            "generateBackupJson is back -- this mints a shareable copy of user data",
            code.contains("generateBackupJson")
        )
        assertFalse("exportAndShareBackup is back", code.contains("exportAndShareBackup"))
        assertFalse("exportAndShareFile is back", code.contains("exportAndShareFile"))
    }

    @Test
    fun `the dialog that offered the export is deleted`() {
        assertFalse(
            "DataBackupDialog.kt exists again -- it is the screen Requirement 50 removes",
            File("src/main/java/com/example/ui/components/DataBackupDialog.kt").exists()
        )
    }

    @Test
    fun `the drawer has no backup entry and no callback for one`() {
        val drawer = source("src/main/java/com/example/ui/components/NavigationDrawer.kt")
        assertFalse(
            "the drawer still has an onOpenDataBackup callback",
            drawer.contains("onOpenDataBackup")
        )
        assertFalse(
            "the drawer still shows the backup row",
            drawer.contains("drawer_backup_title")
        )
    }

    @Test
    fun `the privacy sheet asks for a copy rather than downloading one`() {
        val sheet = source("src/main/java/com/example/ui/components/AccountComplianceDialog.kt")
        assertFalse(
            "'Download my data' wording is back in the privacy sheet",
            sheet.contains("Download my data")
        )
        assertTrue(
            "the sheet must still offer a way to ask for your information",
            sheet.contains("Ask for a copy of my information")
        )
    }

    @Test
    fun `the server refuses an export that no verified request authorised`() {
        // The app half can be bypassed by an old APK or a crafted call, so the control has to exist on the
        // server too. This asserts the gate is present rather than trusting the UI removal.
        val index = File("../../functions/src/index.ts")
        if (!index.exists()) return // unit tests run from the app module; the server is checked in CI
        val text = index.readText()
        assertTrue(
            "exportMyData no longer requires a requestId",
            text.contains("const requestId = typeof data?.requestId")
        )
        assertTrue(
            "exportMyData no longer checks the request is verified",
            text.contains("mayProduceExport(accessRequest)")
        )
    }
}

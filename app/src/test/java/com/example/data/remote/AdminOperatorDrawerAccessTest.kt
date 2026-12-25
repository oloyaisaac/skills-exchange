package com.example.data.remote

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

@RunWith(JUnit4::class)
class AdminOperatorDrawerAccessTest {

    private fun granted(vararg capabilities: AdminCapability) = AdminAccess.Granted(
        capabilities = capabilities.toSet(),
        provisioned = true,
        malformed = false,
        roles = setOf("scoped_operator"),
    )

    @Test
    fun `each capability exposes only its mapped operator destinations`() {
        for (capability in AdminCapability.entries) {
            val expected = AdminOperatorDrawerEntry.entries
                .filterTo(linkedSetOf()) { it.requiredCapability == capability }
            assertEquals(
                "only entries whose callable read-capability is held may appear for $capability",
                expected,
                granted(capability).visibleOperatorDrawerEntries(),
            )
        }
    }

    @Test
    fun `incident read exposes only the four incident queues`() {
        assertEquals(
            setOf(
                AdminOperatorDrawerEntry.SOS_DESK,
                AdminOperatorDrawerEntry.INCAPACITY_DESK,
                AdminOperatorDrawerEntry.IMPERSONATION_DESK,
                AdminOperatorDrawerEntry.SAFETY_REPORTS,
            ),
            granted(AdminCapability.INCIDENT_READ).visibleOperatorDrawerEntries(),
        )
    }

    @Test
    fun `loading unavailable non-admin and malformed access all fail closed`() {
        val states = listOf(
            AdminAccess.Loading,
            AdminAccess.Unavailable("offline"),
            AdminAccess.NotAdmin,
            AdminAccess.Granted(
                capabilities = AdminCapability.all(),
                provisioned = true,
                malformed = true,
                roles = emptySet(),
            ),
        )
        for (access in states) {
            assertTrue("$access must not expose operator destinations", access.visibleOperatorDrawerEntries().isEmpty())
        }
    }

    @Test
    fun `a legacy admin with every server capability sees every mapped destination`() {
        val legacyAdmin = AdminAccess.Granted(
            capabilities = AdminCapability.all(),
            provisioned = false,
            malformed = false,
            roles = setOf("legacy_admin"),
        )
        assertEquals(AdminOperatorDrawerEntry.entries.toSet(), legacyAdmin.visibleOperatorDrawerEntries())
    }

    private fun repositoryFile(relativePath: String): File {
        var directory: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (directory != null) {
            val candidate = File(directory, relativePath)
            if (candidate.isFile) return candidate
            directory = directory.parentFile
        }
        throw AssertionError("could not find $relativePath from ${System.getProperty("user.dir")}")
    }

    @Test
    fun `every mapped destination is guarded in the drawer and the host boolean is absent`() {
        val source = repositoryFile("app/src/main/java/com/example/ui/components/NavigationDrawer.kt").readText()
        for (entry in AdminOperatorDrawerEntry.entries) {
            assertTrue(
                "${entry.name} must be rendered only inside its capability check",
                source.contains("if (AdminOperatorDrawerEntry.${entry.name} in operatorEntries)"),
            )
        }
        assertFalse("the drawer must not accept a host-supplied admin override", source.contains("isAdminUnlocked"))
    }

    @Test
    fun `opening the drawer invalidates the cached grant before publishing open state`() {
        val source = repositoryFile("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").readText()
        val start = source.indexOf("fun setNavigationDrawerOpen(open: Boolean)")
        val end = source.indexOf("\n    fun setThemeMode", start)
        assertTrue("setNavigationDrawerOpen must exist", start >= 0)
        assertTrue("could not isolate setNavigationDrawerOpen", end > start)
        val body = source.substring(start, end)
        val invalidation = body.indexOf("adminAccess.value = com.example.data.remote.AdminAccess.Loading")
        val publishOpen = body.indexOf("isNavigationDrawerOpen.value = open")
        assertTrue("a cached capability must be cleared before the drawer opens", invalidation >= 0 && invalidation < publishOpen)
        assertTrue("an in-flight answer from the previous open must be invalidated", body.contains("adminAccessRequestGeneration++"))
    }

    @Test
    fun `every drawer opening forces a fresh token and does not reuse stale capabilities`() {
        val viewModel = repositoryFile("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").readText()
        val start = viewModel.indexOf("fun refreshAdminAccessOnDrawerOpen()")
        val end = viewModel.indexOf("\n    /** Whether a signed-in account exists", start)
        assertTrue("refreshAdminAccessOnDrawerOpen must exist", start >= 0)
        assertTrue("could not isolate refreshAdminAccessOnDrawerOpen", end > start)
        val refreshBody = viewModel.substring(start, end)
        assertTrue(refreshBody.contains("adminAccess.value = com.example.data.remote.AdminAccess.Loading"))
        assertTrue(refreshBody.contains("adminAccess.value = com.example.data.remote.AdminAccess.NotAdmin"))
        assertTrue(refreshBody.contains("verifyAdminAccess(forceRefreshToken = true)"))
        assertFalse(refreshBody.contains("current is com.example.data.remote.AdminAccess.Granted"))
        assertTrue(
            "a late result from an older token must not overwrite the latest fail-closed state",
            viewModel.contains("if (requestGeneration != adminAccessRequestGeneration) return@launch"),
        )

        val service = repositoryFile("app/src/main/java/com/example/data/remote/FirebaseService.kt").readText()
        val serviceStart = service.indexOf("suspend fun checkAdminAccess(forceRefreshToken: Boolean = false)")
        val serviceEnd = service.indexOf("\n    /** The callable error code", serviceStart)
        assertTrue("could not isolate checkAdminAccess", serviceStart >= 0 && serviceEnd > serviceStart)
        val serviceBody = service.substring(serviceStart, serviceEnd)
        val tokenRefresh = serviceBody.indexOf("currentUser.getIdToken(true).await()")
        val capabilityCall = serviceBody.indexOf("getHttpsCallable(\"getAdminAccess\")")
        assertTrue("an ID-token refresh must be awaited before reading server capabilities", tokenRefresh >= 0 && tokenRefresh < capabilityCall)
    }
}

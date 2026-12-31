package com.example.data.remote

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * The Android app is a customer/worker surface, not an operator console. This test pins the native UI
 * boundary while keeping the customer-facing safety, account, and training routes available.
 */
@RunWith(JUnit4::class)
class AndroidAdminNavigationDecommissionTest {

    private fun repositoryFile(relativePath: String): File {
        var directory: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (directory != null) {
            val candidate = File(directory, relativePath)
            if (candidate.isFile) return candidate
            directory = directory.parentFile
        }
        throw AssertionError("could not find $relativePath")
    }

    @Test
    fun `native drawer and MainScreen no longer expose operator destinations`() {
        val drawer = repositoryFile("app/src/main/java/com/example/ui/components/NavigationDrawer.kt").readText()
        val screen = repositoryFile("app/src/main/java/com/example/ui/screens/MainScreen.kt").readText()
        val removedSurfaceNames = listOf(
            "AdminOperatorDrawerEntry",
            "operatorEntries",
            "drawer_section_operator",
            "AdminVerificationQueueSheet(",
            "TradeLicenceQueueSheet(",
            "SafetyReportQueueSheet(",
            "SafetyAppealQueueSheet(",
            "DataAccessQueueSheet(",
            "AdminSmsMessagingSheet(",
            "AdminSupportTicketSheet(",
            "AdminSosDeskSheet(",
            "AdminDisputeArbitrationSheet(",
            "ImpersonationDeskSheet(",
            "IncapacityDeskSheet(",
            "AnnouncementComposerSheet(",
            "MaintenanceModeSheet(",
            "refreshAdminAccessOnDrawerOpen()",
        )
        for (name in removedSurfaceNames) {
            assertFalse("$name must not be reachable from the Android operator UI", drawer.contains(name) || screen.contains(name))
        }
    }

    @Test
    fun `customer and worker self-service routes remain in the native UI`() {
        val drawer = repositoryFile("app/src/main/java/com/example/ui/components/NavigationDrawer.kt").readText()
        val screen = repositoryFile("app/src/main/java/com/example/ui/screens/MainScreen.kt").readText()
        for (entry in listOf(
            "drawer_wallet_title",
            "drawer_history_title",
            "drawer_kyc_title",
            "onOpenIdentity()",
            "drawer_safety_title",
            "onOpenSafetyAppeal()",
            "onOpenImpersonationCheck()",
            "drawer_announcements_title",
            "onOpenAnnouncements()",
            "onOpenSupportTicketCenter()",
        )) {
            assertTrue("the customer-facing drawer route $entry must remain", drawer.contains(entry))
        }
        for (surface in listOf(
            "SafetyIncidentSheet(",
            "SafetyAppealSheet(",
            "SupportImpersonationSheet(",
            "AnnouncementsSheet(",
            "SupportTicketCenterSheet(",
            "IdentityVerificationSheet(",
            "ProfileSettingsSheet(",
        )) {
            assertTrue("customer/worker surface $surface must remain composed", screen.contains(surface))
        }
        assertTrue(screen.contains("onOpenImpersonationCheck = { isImpersonationOpen = true }"))
        assertTrue(
            "the signed-in announcement callable must not be opened as a guest",
            drawer.contains("if (!isAuthenticated) onTriggerAuth() else onOpenAnnouncements()"),
        )
    }

    @Test
    fun `service status remains user-facing but read-only in Android`() {
        val drawer = repositoryFile("app/src/main/java/com/example/ui/components/NavigationDrawer.kt").readText()
        val screen = repositoryFile("app/src/main/java/com/example/ui/screens/MainScreen.kt").readText()
        val statusSheet = repositoryFile("app/src/main/java/com/example/ui/components/MaintenanceStatusSheet.kt").readText()
        assertTrue(drawer.contains("drawer_service_status_title"))
        assertTrue(drawer.contains("onOpenMaintenanceStatus()"))
        assertTrue(screen.contains("MaintenanceStatusSheet("))
        assertTrue(screen.contains("onOpenMaintenanceStatus = {"))
        assertTrue(statusSheet.contains("state.statusRefreshFailed && state.pauses.isEmpty()"))
        assertTrue(statusSheet.contains("R.string.service_status_unavailable"))
        for (operatorControl in listOf("onEnter", "onExit", "state.canManage", "enterMaintenanceMode", "exitMaintenanceMode")) {
            assertFalse("read-only service status must not expose $operatorControl", statusSheet.contains(operatorControl))
        }
    }

    @Test
    fun `server-owned worker training and review request remain self-service`() {
        val screen = repositoryFile("app/src/main/java/com/example/ui/screens/MainScreen.kt").readText()
        val viewModel = repositoryFile("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").readText()
        assertTrue(screen.contains("WorkerTrainingScreen("))
        assertTrue(screen.contains("onRefreshTrainingStatus = { viewModel.refreshTrainingStatus() }"))
        assertTrue(screen.contains("onRequestTrainingReview = { viewModel.requestTrainingReview() }"))
        assertTrue(viewModel.contains("repository.refreshMyWorkerTrainingState(userId)"))
        assertTrue(viewModel.contains("repository.requestMyWorkerTrainingReview(userId)"))
    }
}

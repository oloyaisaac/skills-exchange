package com.example.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * R15-P2-01 / R15-P2-02: notification read state.
 *
 * Source assertions, matching the style of the other guard-backed tests in this suite: the behaviour
 * lives inside a composable and a `viewModelScope.launch`, so the reachable property is the shape of
 * the code that wires them. The runtime half is `check_notification_read_state`.
 *
 * The rule being protected: opening one message must clear one badge, and a developer affordance
 * must not reach a release build.
 */
class NotificationReadStateF15Test {

    private fun source(relative: String): String {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            val candidate = File(dir, relative)
            if (candidate.isFile) return candidate.readText()
            dir = dir.parentFile
        }
        throw AssertionError("Could not locate $relative from ${System.getProperty("user.dir")}")
    }

    private fun main() = source("app/src/main/java/com/example/ui/screens/MainScreen.kt")
    private fun drawer() = source("app/src/main/java/com/example/ui/components/NotificationDrawer.kt")
    private fun viewModel() =
        source("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt")

    @Test
    fun `opening one notification clears one badge`() {
        val body = main()
            .substringAfter("fun handleNotificationClick(notification: NotificationEntity)")
            .substringBefore("if (isNotificationDrawerOpen)")

        assertTrue(
            "the tapped notification must be the one that becomes read",
            body.contains("viewModel.markNotificationRead(notification.id)")
        )
        // A one-tap-clear-all was the defect: it silently consumed unread state the user never saw.
        assertTrue(
            "opening one notification must not mark every notification read",
            !body.contains("viewModel.markAllNotificationsRead()")
        )
    }

    @Test
    fun `the per-row read is scoped to the signed-in account`() {
        val body = viewModel()
            .substringAfter("fun markNotificationRead(notificationId: String)")
            .substringBefore("fun markAllNotificationsRead()")

        assertTrue("the read path must resolve the authenticated uid", body.contains("currentAuthenticatedUid()"))
        // Without this, an id from another account's row could be flipped to read on this device.
        assertTrue(
            "the row must be checked to belong to the current user",
            body.contains("it.userId == userId")
        )
    }

    @Test
    fun `a developer test alert cannot be triggered in a release build`() {
        val body = drawer()
        if (!body.contains("Trigger Test OS Notification")) return // button removed entirely: fine
        assertTrue(
            "the test-notification button must be gated on BuildConfig.DEBUG",
            body.contains("BuildConfig.DEBUG")
        )
    }

    @Test
    fun `the unread count only counts unread rows`() {
        // The badge is derived, never stored: a stored count drifts the first time a write path is
        // added and does not update it. This pins the query rather than the value.
        val daos = source("app/src/main/java/com/example/data/db/Daos.kt")
        val query = daos.substringAfter("COUNT(*) FROM notifications").substringBefore("\n")
        assertTrue("the unread query must filter on isRead", query.contains("isRead = 0"))
        assertEquals(
            "exactly one unread-count query should exist for the drawer",
            1,
            Regex("""COUNT\(\*\) FROM notifications WHERE userId = :userId AND isRead = 0""")
                .findAll(daos).count()
        )
    }
}

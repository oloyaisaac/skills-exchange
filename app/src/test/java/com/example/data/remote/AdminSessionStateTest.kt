package com.example.data.remote

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * AUDIT-R39: operator state outlived the operator's session.
 *
 * `isAdminVerified` is a plain `MutableStateFlow(false)` that flips only inside `verifyAdminAccess`.
 * `logoutUser` cleared seventeen other state holders and not this one, so after an administrator
 * signed out the flag stayed true. The next account to sign in on that device saw the "Operator"
 * badge in the navigation drawer and an unlocked console:
 *
 *   - `AdminQueueBanner` told them decisions were enabled and hid the unlock button;
 *   - the verification queue still held the previous operator's rows -- masked national IDs and
 *     private document paths for other people's applications;
 *   - the SOS queue still held live incidents with their locations;
 *   - the dispute queue still held two other people's arbitration, plus any decision in progress.
 *
 * Nothing was authorised that should not have been: every callable behind those buttons checks the
 * `admin` claim. The defect is that a non-admin was shown another operator's private data and was
 * told they had operator access -- and on a shared device that is the normal case, not an edge one.
 *
 * This is a static assertion rather than a behavioural one because the ViewModel needs Firebase,
 * Room and a coroutine dispatcher to construct; what it pins is the shape of the fix, which is what
 * a regression would remove.
 */
class AdminSessionStateTest {

    private fun repoRoot(): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            if (File(dir, "settings.gradle.kts").exists()) return dir
            dir = dir.parentFile
        }
        throw AssertionError("could not find the repository root from ${System.getProperty("user.dir")}")
    }

    private val viewModel = File(
        repoRoot(),
        "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt"
    ).readText()

    /** The body of `fun logoutUser()`, brace-balanced. */
    private fun logoutBody(): String {
        val start = viewModel.indexOf("fun logoutUser()")
        require(start >= 0) { "logoutUser() not found" }
        val open = viewModel.indexOf('{', start)
        var depth = 0
        var index = open
        while (index < viewModel.length) {
            when (viewModel[index]) {
                '{' -> depth += 1
                '}' -> {
                    depth -= 1
                    if (depth == 0) return viewModel.substring(open, index + 1)
                }
            }
            index += 1
        }
        throw AssertionError("unbalanced braces in logoutUser()")
    }

    @Test
    fun `signing out clears the operator flag`() {
        val body = logoutBody()
        assertTrue(
            "logoutUser() must clear isAdminVerified, or the next account inherits operator access",
            body.contains("isAdminVerified.value = false")
        )
    }

    @Test
    fun `signing out clears every operator queue, not just the flag`() {
        val body = logoutBody()
        // The flag alone still leaves another operator's rows on screen.
        val holders = mapOf(
            "adminVerificationQueue" to "the verification queue (masked IDs, private document paths)",
            "_adminSosQueue" to "the SOS queue (live incidents with locations)",
            "adminDisputeQueue" to "the dispute queue (two other people's arbitration)",
            "selectedDispute" to "the dispute being decided",
            "arbitrationResult" to "the decision in progress"
        )
        for ((holder, what) in holders) {
            assertTrue(
                "logoutUser() must clear $holder -- it holds $what",
                body.contains("$holder.value = emptyList()") || body.contains("$holder.value = null")
            )
        }
    }

    @Test
    fun `the flag cannot be set from the client without a server answer`() {
        // The reason clearing on logout is the whole fix: there is no local path that grants it.
        val assignments = viewModel.lines()
            .filter { it.contains("isAdminVerified.value =") }
            .map { it.trim() }
        for (line in assignments) {
            assertTrue(
                "isAdminVerified may only be assigned false or the result of the server check, found: $line",
                line.contains("= false") || line.contains("= verified")
            )
        }
    }
}

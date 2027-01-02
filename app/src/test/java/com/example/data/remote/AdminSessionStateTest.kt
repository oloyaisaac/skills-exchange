package com.example.data.remote

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * AUDIT-R39: operator state outlived the operator's session.
 *
 * `isAdminVerified` WAS a plain `MutableStateFlow(false)` that flipped only inside `verifyAdminAccess`.
 * GAP-006 replaced it with `adminAccess`, a model carrying the capability set and role names, and
 * `isAdminVerified` is now derived from it -- so there is no settable flag left that logout could forget.
 * `logoutUser` originally cleared seventeen other state holders and not this one, so after an administrator
 * signed out the flag stayed true. The native operator destinations have since been decommissioned; keep
 * the regression guard so a future authorized client cannot inherit stale capability state or queue data.
 * Before those native routes were removed, the stale state meant:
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
        // GAP-006 moved the operator state from a boolean into `adminAccess`, a model that also carries
        // the capability set and the role names. `isAdminVerified` is now DERIVED from it rather than an
        // independent flag, so the flag cannot be assigned at all -- there is no setter to forget.
        //
        // Asserting the derived-state FIX rather than the old identifier: logout must put the model back
        // to `Loading`, which is what makes `isAdminVerified` read false. Pinning the literal
        // `isAdminVerified.value = false` would now pass by accident if the line were dead code, and
        // would fail the moment the state was legitimately refactored -- which is what happened.
        val clearsTheModel = body.contains("adminAccess.value = com.example.data.remote.AdminAccess.Loading") ||
            body.contains("adminAccess.value = AdminAccess.Loading")
        assertTrue(
            "logoutUser() must reset adminAccess to Loading, or the next account inherits operator access",
            clearsTheModel
        )
        // And the derived flag must stay derived -- a stored boolean that logout forgets is the original bug.
        assertTrue(
            "isAdminVerified must remain derived from adminAccess so it cannot hold a stale grant",
            viewModel.contains("val isAdminVerified: kotlinx.coroutines.flow.StateFlow<Boolean> = adminAccess") ||
                viewModel.contains("val isAdminVerified: StateFlow<Boolean> = adminAccess")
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
        // GAP-006 made this stronger, not weaker: the flag is now derived from `adminAccess`, and
        // `adminAccess` is only ever set from `repository.checkAdminAccess()` (a server answer) or to
        // `Loading` (cleared). There is no assignment that could grant access, so this loop should find
        // either zero assignments or only the two permitted shapes.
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

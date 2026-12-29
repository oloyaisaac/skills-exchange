package com.example.data.remote

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * C2-1 (Test G): `users/{uid}` privacy invariants in `firestore.rules`.
 *
 * The audit found `allow read: if isAuthenticated();` on `match /users/{userId}`, which let any
 * signed-in user read every account document (phone number, backup contact — a third party's
 * number — and profile details). These tests guard the owner-or-admin shape of that rule.
 *
 * They are deliberately static assertions over the rules source: the Firestore emulator is not
 * available to the JVM unit-test task, so they cannot replace an emulator run. To verify the
 * behaviour end-to-end, run:
 *
 * ```
 * firebase emulators:exec --only firestore "node --test functions/test/"
 * ```
 *
 * (or any emulator-backed rules test) with a collection of `users/{uid}` documents and confirm
 * that user A receives PERMISSION_DENIED when reading user B's document, while the owner and an
 * `admin`-claimed user succeed.
 */
@RunWith(JUnit4::class)
class FirestoreUsersReadPrivacyTest {

    private fun rulesFile(): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(5) {
            val current = dir ?: throw AssertionError("firestore.rules not found from the test working directory")
            val candidate = File(current, "firestore.rules")
            if (candidate.isFile) return candidate
            dir = current.parentFile
        }
        throw AssertionError("firestore.rules not found above ${System.getProperty("user.dir")}")
    }

    /** The `match /users/{userId} { ... }` block, from its declaration to the next collection rule. */
    private fun usersBlock(): String {
        val text = rulesFile().readText()
        val start = text.indexOf("match /users/{userId}")
        assertTrue("a match /users/{userId} block must exist", start >= 0)
        val nextMatch = text.indexOf("match /providers/", start)
        val end = if (nextMatch > start) nextMatch else text.length
        return text.substring(start, end)
    }

    @Test
    fun `user documents are not readable by every authenticated user`() {
        assertFalse(
            "An authenticated user must not be able to read arbitrary users/{uid} documents",
            usersBlock().contains("allow read: if isAuthenticated();")
        )
    }

    @Test
    fun `user documents are readable by their owner`() {
        // SEC-010: this pinned `allow read: if isDocOwner(userId) || isAdmin();` exactly. That is the
        // DEFECT the milestone exists to remove -- flat isAdmin() let a read_only_auditor, a support agent
        // and a payment administrator all read any account, where the server's table says only the roles
        // holding user.read may. The capability is `user.read` and it happens to be every role today, so the
        // gate is `canReadAccounts()`, which is `isAnyAdminRole()`; the guarantee this test exists for is
        // that the OWNER still reads their own document, and that is asserted on its own below rather than
        // bundled with the exact string.
        val block = usersBlock()
        assertTrue(
            "The owning user must still be able to read their own document",
            block.contains("isDocOwner(userId)")
        )
        assertTrue(
            "The admin branch must be the capability gate, not the flat claim",
            block.contains("canReadAccounts()")
        )
    }

    @Test
    fun `admin read capability is preserved`() {
        val text = rulesFile().readText()
        // SEC-010: was `usersBlock().contains("isAdmin()")`. The read branch is now `canReadAccounts()`,
        // which resolves to `isAnyAdminRole()` -> `hasAnyRole(...)` -> `isAdmin()`, so the claim is still
        // consulted -- but asserting the literal string would pin the flat gate back. The intent is "an
        // administrator can still read", and `canReadAccounts()` is that statement.
        assertTrue(
            "admin reads must remain possible",
            usersBlock().let { it.contains("canReadAccounts()") || it.contains("isAdmin()") }
        )
        assertTrue("the admin helper must still exist", text.contains("function isAdmin()"))
        // The claim must be read with `.get()`, NOT dot access. Dot access on a token that has no
        // `admin` claim raises "Property admin is undefined on object", and an erroring
        // subexpression denies the whole rule -- so the old form silently depended on `isAdmin()`
        // only ever appearing after an already-satisfied condition. The emulator caught a real user
        // being denied for that reason; this pins the total form so it cannot come back.
        assertTrue(
            "the admin claim must be read without erroring on an absent claim",
            text.contains("request.auth.token.get('admin', false) == true")
        )
        assertFalse(
            "dot access raises on an absent claim and must not return",
            text.contains("request.auth.token.admin == true")
        )
    }

    @Test
    fun `owner-only writes and privileged field protection are unchanged`() {
        val block = usersBlock()
        // AUDIT-R19: `create` used to be owner-only with NO field restriction, so a brand-new
        // account could be born carrying `admin: true`. It now carries the same guard as `update`.
        // TASK-19 tightened both: `create` additionally refuses a VERIFIED account (so a verified
        // worker cannot shed a legal name by deleting the profile and recreating it), and `update`
        // additionally refuses a CHANGE to `fullName`/`phoneNumber` once verified. The older assertions
        // pinned the exact line, so they failed when the line grew -- correctly, and this is the update.
        // Item C: `create` now ALSO refuses while ONBOARDING is paused, so the pinned line grew again.
        // The three guarantees this test exists for are asserted INDIVIDUALLY rather than by matching
        // one exact string: pinning the whole line made every addition to it look like a regression,
        // and the temptation then is to delete the assertion instead of reading it.
        assertTrue("create must stay owner-only", block.contains("isDocOwner(userId)"))
        assertTrue(
            "create must refuse privileged fields",
            block.contains("allow create: if") &&
                Regex("allow create: if[^;]*createsPrivilegedUserFields\\(\\)").containsMatchIn(block)
        )
        assertTrue(
            "create must refuse a verified account",
            Regex("allow create: if[^;]*isVerifiedIdentity\\(userId\\)").containsMatchIn(block)
        )
        assertTrue(
            "create must refuse while ONBOARDING is paused",
            Regex("allow create: if[^;]*capabilityPaused\\('ONBOARDING'\\)").containsMatchIn(block)
        )
        assertTrue(
            "update must remain owner-only and honor the account-deletion fence",
            block.contains("allow update: if isDocOwner(userId) && !accountDeletionLocked(userId) &&")
        )
        assertTrue(
            "update must refuse privileged fields and server-managed age confirmations",
            block.contains("!touchesPrivilegedUserFields() && !touchesAgeConfirmation()")
        )
        assertTrue(
            "update must refuse an identity change once verified",
            block.contains("&& (!changesIdentityField() || !isVerifiedIdentity(userId));")
        )
        assertTrue(
            "the privileged-field guard must still cover the worker authorization fields",
            rulesFile().readText().contains("'workerKycStatus', 'isWorkerActivated', 'isProviderActivated', 'admin', 'trainingCompleted'")
        )
    }
}

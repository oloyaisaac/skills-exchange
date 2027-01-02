package com.example.data.remote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * R07: the security invariants a reader can verify from the rule files themselves.
 *
 * The emulator suite (`rules-test/`) executes the rules; this test is the cheap guard that also runs
 * wherever the emulator does not, and it fails on the *shape* of the defect rather than on a single
 * request: a public read reappearing, a server-owned field losing its pin, or an erasure rule
 * disappearing.
 */
class SecurityRulesInvariantsTest {

    private val firestore: String by lazy { repoFile("firestore.rules").readText() }
    private val storage: String by lazy { repoFile("storage.rules").readText() }

    /**
     * The body of the rule block whose header line contains [header], found by brace balance.
     *
     * The opening brace is taken from the header line itself, so path templates like
     * `match /users/{userId} {` are not mistaken for the body.
     */
    private fun block(source: String, header: String): String {
        val start = source.indexOf(header)
        assertTrue("missing rule block: $header", start >= 0)
        val lineEnd = source.indexOf('\n', start).let { if (it < 0) source.length else it }
        val open = source.lastIndexOf('{', lineEnd)
        assertTrue("no rule body on the header line: $header", open in start..lineEnd)

        var index = open
        var depth = 0
        val builder = StringBuilder()
        while (index < source.length) {
            val char = source[index]
            if (char == '{') depth += 1
            if (char == '}') {
                depth -= 1
                if (depth == 0) {
                    builder.append(char)
                    return builder.toString()
                }
            }
            builder.append(char)
            index += 1
        }
        return builder.toString()
    }

    @Test
    fun `no Firestore collection is readable by everyone`() {
        assertEquals(
            "firestore.rules must contain no 'allow read: if true'",
            0,
            Regex("allow read\\s*:\\s*if true").findAll(firestore).count()
        )
        assertFalse(firestore.contains("allow read, write: if true"))
    }

    @Test
    fun `only the public asset prefix is world-readable in Storage`() {
        assertTrue(block(storage, "match /public/{allPaths=**}").contains("allow read: if true"))

        // Walk every match block in the file; only the public prefix may allow an anonymous read.
        val headers = storage.lines().filter { it.contains("match /") && !it.contains("match /b/{bucket}/o") }
        assertTrue("expected several storage blocks", headers.size >= 6)
        for (header in headers) {
            val body = block(storage, header.trim())
            if (body.contains("allow read: if true")) {
                assertTrue("unexpected public read in: $header", header.contains("match /public/"))
            }
        }

        // Avatars specifically: R07-P2-07 closed the public read.
        for (header in listOf("match /avatars/{userId}/{allPaths=**}", "match /users/{userId}/avatars/{allPaths=**}")) {
            val avatarBlock = block(storage, header)
            assertFalse("$header must not be public", avatarBlock.contains("allow read: if true"))
            assertTrue(avatarBlock.contains("allow read: if isAuthenticated()"))
        }
    }

    @Test
    fun `private identity prefixes stay owner-or-admin only`() {
        for (prefix in listOf("kyc", "guarantors", "certificates")) {
            val body = block(storage, "match /users/{userId}/$prefix/{allPaths=**}")
            // GAP-006/SEC-010: `isAdmin()` was the flat gate; it is now the capability that actually
            // covers identity documents (`verification_officer` or `super_admin`). Still owner-or-admin,
            // and a NARROWER admin: a payment administrator no longer reads a stranger's NIN.
            assertTrue(
                "private $prefix must stay owner-or-identity-reviewer",
                body.contains("isOwner(userId) || canReadIdentityDocuments()")
            )
            assertFalse(body.contains("allow read: if true"))
        }
    }

    @Test
    fun `the doorstep PIN is server-held and job money fields are pinned`() {
        val secrets = block(firestore, "match /job_secrets/{jobId}")
        assertTrue(secrets.contains("allow read, write: if false"))

        val jobUpdate = firestore.substring(firestore.indexOf("match /jobs/{jobId}"))
        for (field in listOf("releasedAt", "payoutAmountUgx", "doorstepPinHash")) {
            assertTrue("$field must be pinned", firestore.contains(field))
        }
        assertTrue(jobUpdate.contains("serverOwnedJobFieldsTouched()"))
        assertTrue(jobUpdate.contains("escrowTransitionAllowed()"))
        assertTrue(jobUpdate.contains("jobMoneyPinned()"))
        // The terminal escrow states are server outcomes, never client choices.
        val escrowHelper = block(firestore, "function escrowTransitionAllowed()")
        assertFalse("RELEASED_TO_WORKER must never be an allowed client value",
            escrowHelper.contains("RELEASED_TO_WORKER"))
    }

    @Test
    fun `profile erasure stays fresh-auth while decision records require server erasure`() {
        val users = block(firestore, "match /users/{userId}")
        assertTrue(users.contains("allow delete: if isDocOwner(userId) && !accountDeletionLocked(userId) && hasFreshAuth()"))
        assertTrue(users.contains("hasNoLegacyEnforcementHoldOnProfileDelete()"))
        for (name in listOf("worker_kyc", "worker_training")) {
            val record = block(firestore, "match /$name/{userId}")
            assertTrue("$name erasure is a server workflow", record.contains("allow delete: if false;"))
            assertFalse("fresh auth is not decision-erasure authority", record.contains("hasFreshAuth()"))
        }
    }

    @Test
    fun `a worker cannot certify their own training or verification`() {
        // FULL-038/FULL-039: document-read capability is not direct client write authority. All
        // clients, including admins, are denied mutations. Training completion approval remains blocked
        // until a trusted programme/attendance evidence source is configured; the server paths currently
        // permit status reads, review requests and non-completing CHANGES_REQUIRED decisions only.
        for (name in listOf("worker_kyc", "worker_training")) {
            val record = block(firestore, "match /$name/{userId}")
            for (action in listOf("create", "update", "delete")) {
                assertTrue("no client $action for $name", record.contains("allow $action: if false;"))
            }
        }

        // The sibling `users/{uid}/verification` bucket had no consumer at all and no field guard;
        // it is closed rather than left as a forgery surface for the next feature to trust.
        val verification = block(firestore, "match /verification/{docId}")
        assertFalse(
            "an owner-writable verification document is a forgery bucket",
            verification.contains("allow create, update: if isDocOwner(userId) || isAdmin()")
        )
        assertTrue(
            "unused verification bucket has no client writer, including identity reviewers",
            verification.contains("allow write: if false;")
        )
    }

    @Test
    fun `a provider cannot grant themselves activation through the catalogue`() {
        // `providers.isActivated` is what setWorkerActivationStatus refuses to grant without
        // approved KYC and completed training, and what the client reads back to unlock the worker
        // dashboard. The row is owner-writable, so the write had to be field-allowlisted or the
        // whole activation gate -- including an admin suspension -- was advisory.
        val providers = block(firestore, "match /providers/{providerId}")
        assertFalse(
            "a blanket owner update lets a worker set isActivated or kycStatus",
            providers.contains("allow update: if isAuthenticated() && request.auth.uid == providerId;")
        )
        assertTrue(
            "the self-editable set must be an explicit allowlist",
            providers.contains("function isProviderSelfEditable()")
        )
        assertTrue(
            "a create must not arrive pre-activated",
            providers.contains("function isProviderSelfCreatable()")
        )
        // The server-owned fields must not appear in the permitted sets.
        val editableFunction = block(firestore, "function isProviderSelfEditable()")
        assertFalse("isActivated is server-owned", editableFunction.contains("\"isActivated\""))
        assertFalse("kycStatus is server-owned", editableFunction.contains("\"kycStatus\""))
        assertFalse("dispatchPhone is server-owned", editableFunction.contains("\"dispatchPhone\""))
        // `jobAlertDispatch` reads dispatchTopic to choose which SMS topic a worker's alerts go to.
        // It was briefly allowlisted by mistake; it must never be.
        assertFalse("dispatchTopic is server-owned", editableFunction.contains("\"dispatchTopic\""))
        // AUDIT-R39: `rating` and `completedJobsCount` are the reputation every screen displays, and
        // nothing on the server writes either -- `syncProviderToFirestore` runs on the worker's own
        // device. While they were allowlisted a worker could award themselves 5.0 stars. Reputation
        // is derived-only now, and this is the assertion that keeps it that way.
        assertFalse("rating is derived, never self-written", editableFunction.contains("\"rating\""))
        assertFalse(
            "completedJobsCount is derived, never self-written",
            editableFunction.contains("\"completedJobsCount\"")
        )

        // The allowlist must stay a superset of the client payload, or the app's own catalogue sync
        // is denied. `id` was missing once and CI caught it; assert it is covered explicitly.
        assertTrue(
            "id is written by syncProviderToFirestore and must be allowed",
            editableFunction.contains("'id'")
        )
    }

    @Test
    fun `legacy hold fields, privileged fields and the money ledger stay server-owned`() {
        assertTrue(firestore.contains("touchesPrivilegedUserFields()"))
        val userUpdateFields = block(firestore, "function touchesPrivilegedUserFields()")
        val userCreateFields = block(firestore, "function createsPrivilegedUserFields()")
        for (field in listOf("suspended", "isSuspended", "isRestricted")) {
            assertTrue("$field must be protected on user updates", userUpdateFields.contains("'$field'"))
            assertTrue("$field must be protected on user creation", userCreateFields.contains("'$field'"))
        }
        val transactions = block(firestore, "match /momo_transactions/{txId}")
        assertTrue(
            "clients cannot create ledger rows",
            transactions.contains("allow create: if false")
        )
        assertTrue(
            "even settlement administrators cannot update the ledger",
            transactions.contains("allow update: if false")
        )
        assertTrue(
            "clients cannot delete ledger rows",
            transactions.contains("allow delete: if false")
        )
        assertFalse(
            "the ledger must not have a role-scoped client update",
            transactions.contains("allow update: if canSettlePayments()")
        )

        val referenceClaims = block(firestore, "match /momo_transaction_reference_registry/{referenceHash}")
        assertTrue(
            "collection alias claims are private and Admin-SDK-only",
            referenceClaims.contains("allow read, write: if false")
        )

        // FULL-001 is limited to momo_transactions. Keep the existing payout authorization pinned.
        val payouts = block(firestore, "match /momo_payouts/{payoutId}")
        assertTrue(payouts.contains("allow create: if canSettlePayments()"))
        assertTrue(payouts.contains("allow update: if canSettlePayments()"))

        assertTrue(block(firestore, "match /admin_audit/{auditId}").contains("allow write: if false"))
        assertTrue(block(firestore, "match /refunds/{refundId}").contains("allow write: if false"))
    }

    @Test
    fun `release hardening is switched on in the build`() {
        val gradle = repoFile("app/build.gradle.kts").readText()
        assertTrue(gradle.contains("isMinifyEnabled = true"))
        assertTrue(gradle.contains("isShrinkResources = true"))
        assertTrue(File(repoFile("app/proguard-rules.pro").path).readText().contains("com.example.data.db"))
        val manifest = repoFile("app/src/main/AndroidManifest.xml").readText()
        assertTrue(manifest.contains("android:allowBackup=\"false\""))
        assertFalse("no cleartext traffic in release", manifest.contains("usesCleartextTraffic=\"true\""))
    }

    private fun repoFile(relative: String): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (dir != null) {
            if (File(dir, "settings.gradle.kts").exists()) return File(dir, relative)
            dir = dir.parentFile
        }
        return File(relative)
    }
}

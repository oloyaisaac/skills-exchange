package com.example.ui.viewmodel

import java.io.File
import com.example.data.db.UserProfileEntity
import com.example.data.remote.FirebaseService
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * N6: an approved worker must actually be able to reach the worker dashboard.
 *
 * `isWorkerAuthorized` requires six facts, and two of them had no writer anywhere in the app:
 * `workerKycStatus == "APPROVED"` (only ever written as `UNVERIFIED`/`NOT_APPLIED`/`SUBMITTED`)
 * and `isWorkerActivated == true` (nothing ever set it to true). Both grants already existed
 * server-side, written by the admin callables into `worker_kyc/{uid}.status` and
 * `providers/{uid}.isActivated`, but no client code read them. So a worker approved by an admin was
 * still refused the dashboard, permanently, on every device.
 *
 * [SkillsExchangeViewModel.resolveWorkerPrivileges] is the merge step; these tests pin both
 * directions: the grant must arrive, and nothing may be granted that the server did not say.
 */
@RunWith(JUnit4::class)
class WorkerPrivilegeGrantN6Test {

    private fun profile(
        id: String = "worker_uid",
        kycStatus: String = "UNVERIFIED",
        activated: Boolean = false,
        trainingDone: Boolean = true,
        initialRole: String = "WORKER"
    ) = UserProfileEntity(
        id = id,
        phoneNumber = "+256700123456",
        fullName = "Amina Nakato",
        district = "Kawempe",
        initialRole = initialRole,
        currentActiveMode = "WORKER",
        workerKycStatus = kycStatus,
        isWorkerActivated = activated,
        trainingCompleted = trainingDone,
        isOnboardingCompleted = true
    )

    private fun availablePrivileges(
        kycStatus: String = "UNVERIFIED",
        activated: Boolean = false,
        trainingCompleted: Boolean = false,
        kycStatusAvailable: Boolean = true,
        activationStatusAvailable: Boolean = true,
        trainingStatusAvailable: Boolean = true
    ) = FirebaseService.WorkerPrivileges(
        kycStatus = kycStatus,
        isActivated = activated,
        trainingCompleted = trainingCompleted,
        kycStatusAvailable = kycStatusAvailable,
        activationStatusAvailable = activationStatusAvailable,
        trainingStatusAvailable = trainingStatusAvailable
    )

    private fun source(relativePath: String): String {
        val candidates = listOf(File("src/main/java/$relativePath"), File("app/src/main/java/$relativePath"))
        val file = candidates.firstOrNull { it.exists() }
        assertTrue("could not locate $relativePath from ${File(".").absolutePath}", file != null)
        return file!!.readText()
    }

    @Test
    fun `worker KYC payload follows canonical status presence before the legacy alias`() {
        assertEquals(
            "REJECTED",
            FirebaseService.workerKycStatusFromData(mapOf("status" to "REJECTED", "kycStatus" to "APPROVED"))
        )
        assertEquals(
            "APPROVED",
            FirebaseService.workerKycStatusFromData(mapOf("status" to "APPROVED", "kycStatus" to "REJECTED"))
        )
        assertEquals(
            "",
            FirebaseService.workerKycStatusFromData(mapOf<String, Any?>("status" to null, "kycStatus" to "APPROVED"))
        )
        assertEquals(
            "",
            FirebaseService.workerKycStatusFromData(mapOf("status" to 7, "kycStatus" to "APPROVED"))
        )
        assertEquals("APPROVED", FirebaseService.workerKycStatusFromData(mapOf("kycStatus" to "APPROVED")))
        assertEquals(" APPROVED ", FirebaseService.workerKycStatusFromData(mapOf("status" to " APPROVED ", "kycStatus" to "APPROVED")))
        assertEquals("approved", FirebaseService.workerKycStatusFromData(mapOf("status" to "approved", "kycStatus" to "APPROVED")))
    }

    @Test
    fun `the defect is real - a restored worker fails authorization before the merge`() {
        // The starting position: everything the worker controls is done, but the two admin grants
        // the client never read are still at their fail-closed defaults.
        val row = profile(trainingDone = true)
        assertFalse(
            "an approved-by-admin worker is refused before the server decision is applied",
            SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = row)
        )
    }

    @Test
    fun `the server's approval activation and training unlock the dashboard`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(trainingDone = true),
            privileges = availablePrivileges(kycStatus = "APPROVED", activated = true, trainingCompleted = true)
        )

        assertEquals("APPROVED", merged.workerKycStatus)
        assertTrue(merged.isWorkerActivated)
        assertTrue(
            "the worker can now reach the dashboard",
            SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged)
        )
    }

    @Test
    fun `approval alone is not enough - the dashboard still needs activation`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(),
            privileges = availablePrivileges(kycStatus = "APPROVED")
        )
        assertEquals("APPROVED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertFalse(
            "KYC alone must not unlock the dashboard",
            SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged)
        )
    }

    @Test
    fun `an unread or failed lookup grants nothing`() {
        val row = profile()
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = row,
            privileges = FirebaseService.WorkerPrivileges.NONE
        )
        // FULL-038: Room completion used to be self-written. A failed lookup cannot preserve it.
        assertFalse("an empty answer must clear unverified training", merged.trainingCompleted)
        assertEquals(row.workerKycStatus, merged.workerKycStatus)
        assertEquals(row.isWorkerActivated, merged.isWorkerActivated)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }

    @Test
    fun `unavailable observation defaults fail closed even when values look approved`() {
        val cached = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val synthetic = FirebaseService.WorkerPrivileges(
            kycStatus = "APPROVED", isActivated = true, trainingCompleted = true
        )

        assertFalse(synthetic.kycStatusAvailable)
        assertFalse(synthetic.activationStatusAvailable)
        assertFalse(synthetic.trainingStatusAvailable)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(cached, synthetic)
        assertEquals("UNVERIFIED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertFalse(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(true, merged))
    }

    @Test
    fun `an unapproved client profile keeps its not-applied vocabulary`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(kycStatus = "APPROVED", activated = true, initialRole = "CLIENT"),
            privileges = FirebaseService.WorkerPrivileges.NONE
        )
        assertEquals("NOT_APPLIED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertFalse(merged.trainingCompleted)
    }

    @Test
    fun `privilege refresh uses uncached server reads on both session restore paths`() {
        val remote = source("com/example/data/remote/FirebaseService.kt")
            .substringAfter("suspend fun fetchWorkerPrivileges(userId: String): WorkerPrivileges")
            .substringBefore("data class WorkerPrivileges")
        assertTrue(remote.contains("collection(\"worker_kyc\")"))
        assertTrue(remote.contains("collection(\"providers\")"))
        assertEquals(2, Regex("get\\(com\\.google\\.firebase\\.firestore\\.Source\\.SERVER\\)").findAll(remote).count())
        assertTrue(remote.contains("fetchMyWorkerTrainingState()"))
        assertTrue(remote.contains("kycStatusAvailable = kycStatusAvailable"))

        val viewModelSource = source("com/example/ui/viewmodel/SkillsExchangeViewModel.kt")
        val restore = viewModelSource
            .substringAfter("private suspend fun restoreSession()")
            .substringBefore("    /**\n     * Read authoritative worker gates")
        assertEquals(
            "the cached-session restore and Firebase-only recovery must both re-read server grants",
            2,
            Regex("refreshWorkerPrivilegesFor\\(").findAll(restore).count()
        )
        val phoneLogin = viewModelSource
            .substringAfter("fun loginUser(")
            .substringBefore("// Google Sign-In handling")
        assertTrue("phone onboarding refreshes a same-UID cached grant", phoneLogin.contains("refreshWorkerPrivilegesFor(uid"))
        val googleLogin = viewModelSource
            .substringAfter("private suspend fun completeAuthForExistingUser(")
            .substringBefore("/**\n     * LOC-003")
        assertTrue("recognized Google sign-in refreshes the current grant", googleLogin.contains("refreshWorkerPrivilegesFor(uid"))
    }

    @Test
    fun `only exact server approval unlocks KYC while confirmed outcomes remain visible`() {
        val expectedStatus = mapOf(
            "" to "UNVERIFIED",
            "approved" to "UNKNOWN",
            "APPROVED " to "UNKNOWN",
            "PENDING_REVIEW" to "PENDING_REVIEW",
            "REJECTED" to "REJECTED",
            "CHANGES_REQUIRED" to "CHANGES_REQUIRED",
            "SUBMITTED" to "SUBMITTED"
        )
        expectedStatus.forEach { (value, expected) ->
            val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
                row = profile(),
                privileges = availablePrivileges(kycStatus = value)
            )
            assertEquals("wrong server KYC projection for \"$value\"", expected, merged.workerKycStatus)
            assertFalse("noncanonical/non-approved value \"$value\" granted worker access",
                SkillsExchangeViewModel.isWorkerAuthorized(true, merged))
        }
    }

    @Test
    fun `a failed privilege read clears every cached grant`() {
        val row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = row,
            privileges = FirebaseService.WorkerPrivileges.NONE
        )
        assertEquals("UNVERIFIED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertFalse(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }

    @Test
    fun `server KYC rejection revokes cached approval and remains visibly rejected`() {
        val row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = row,
            privileges = availablePrivileges(
                kycStatus = "REJECTED", activated = false, trainingCompleted = true
            )
        )
        assertEquals("REJECTED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertTrue(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }

    @Test
    fun `unavailable KYC read is distinguishable from a confirmed rejection`() {
        val row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val rejected = availablePrivileges(
            kycStatus = "REJECTED", activated = false, trainingCompleted = false
        )
        val unread = FirebaseService.WorkerPrivileges.NONE

        assertTrue(rejected.kycStatusAvailable)
        assertEquals("REJECTED", SkillsExchangeViewModel.resolveWorkerPrivileges(row, rejected).workerKycStatus)
        assertFalse(unread.kycStatusAvailable)
        assertEquals("UNVERIFIED", SkillsExchangeViewModel.resolveWorkerPrivileges(row, unread).workerKycStatus)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(
            true, SkillsExchangeViewModel.resolveWorkerPrivileges(row, unread)
        ))
    }

    @Test
    fun `unavailable activation or training observation cannot retain cached local completion`() {
        val row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row,
            availablePrivileges(
                kycStatus = "APPROVED", activated = true, trainingCompleted = true,
                activationStatusAvailable = false, trainingStatusAvailable = false
            )
        )
        assertFalse(merged.isWorkerActivated)
        assertFalse(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(true, merged))
    }

    @Test
    fun `server activation revocation clears cached activation`() {
        val row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = row,
            privileges = availablePrivileges(
                kycStatus = "APPROVED", activated = false, trainingCompleted = true
            )
        )
        assertEquals("APPROVED", merged.workerKycStatus)
        assertFalse(merged.isWorkerActivated)
        assertTrue(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }

    @Test
    fun `the demo placeholder row is never granted anything`() {
        // `user_default_me` is the seeded demo identity and `isWorkerAuthorized` rejects it outright.
        val demo = profile(
            id = SkillsExchangeViewModel.DEMO_PROFILE_ID,
            kycStatus = "APPROVED",
            activated = true
        )
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = demo,
            privileges = availablePrivileges(kycStatus = "APPROVED", activated = true)
        )
        assertSame("the demo row is returned untouched", demo, merged)
        assertFalse(
            "the demo identity can never be an authorized worker",
            SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = demo)
        )
    }

    @Test
    fun `training is a separate gate the server decision cannot bypass`() {
        // KYC and activation alone cannot certify training. A missing training observation denies it.
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(trainingDone = false),
            privileges = availablePrivileges(kycStatus = "APPROVED", activated = true)
        )
        assertEquals("APPROVED", merged.workerKycStatus)
        assertTrue(merged.isWorkerActivated)
        assertFalse("training remains required", merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }
    @Test
    fun `server training completion replaces missing local study progress`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(trainingDone = false),
            privileges = availablePrivileges("APPROVED", activated = true, trainingCompleted = true)
        )
        assertTrue(merged.trainingCompleted)
        assertTrue(SkillsExchangeViewModel.isWorkerAuthorized(true, merged))
    }

    @Test
    fun `server incomplete training revokes cached local completion`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(kycStatus = "APPROVED", activated = true, trainingDone = true),
            privileges = availablePrivileges("APPROVED", activated = true, trainingCompleted = false)
        )
        assertFalse(merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(true, merged))
    }

}

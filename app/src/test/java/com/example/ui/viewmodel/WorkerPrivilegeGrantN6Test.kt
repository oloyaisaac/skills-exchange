package com.example.ui.viewmodel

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
        trainingDone: Boolean = true
    ) = UserProfileEntity(
        id = id,
        phoneNumber = "+256700123456",
        fullName = "Amina Nakato",
        district = "Kawempe",
        initialRole = "WORKER",
        currentActiveMode = "WORKER",
        workerKycStatus = kycStatus,
        isWorkerActivated = activated,
        trainingCompleted = trainingDone,
        isOnboardingCompleted = true
    )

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
    fun `the server's approval and activation unlock the dashboard`() {
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(trainingDone = true),
            privileges = FirebaseService.WorkerPrivileges(kycStatus = "APPROVED", isActivated = true)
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
            privileges = FirebaseService.WorkerPrivileges(kycStatus = "APPROVED", isActivated = false)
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
        // Nothing changed, so the very same instance comes back -- no spurious Room write.
        assertSame("an empty answer must be a no-op", row, merged)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }

    @Test
    fun `only the exact server-approved value unlocks KYC`() {
        // Anything a confused or malicious backend could return other than "APPROVED" stays closed.
        listOf("", "approved", "APPROVED ", "PENDING_REVIEW", "REJECTED", "CHANGES_REQUIRED", "SUBMITTED")
            .forEach { value ->
                val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
                    row = profile(),
                    privileges = FirebaseService.WorkerPrivileges(kycStatus = value, isActivated = false)
                )
                assertEquals(
                    "unexpected grant for \"$value\"",
                    "UNVERIFIED",
                    merged.workerKycStatus
                )
            }
    }

    @Test
    fun `a failed read never revokes a grant the local row already holds`() {
        // The worker was approved on an earlier run; this launch happens to be offline or the read
        // failed, so the server answer is NONE. Losing the grant here would lock out a worker the
        // admin had already approved, on nothing more than a dropped connection.
        val row = profile(kycStatus = "APPROVED", activated = true)
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = row,
            privileges = FirebaseService.WorkerPrivileges.NONE
        )
        assertSame("a failed read must not downgrade local state", row, merged)
        assertTrue(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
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
            privileges = FirebaseService.WorkerPrivileges(kycStatus = "APPROVED", isActivated = true)
        )
        assertSame("the demo row is returned untouched", demo, merged)
        assertFalse(
            "the demo identity can never be an authorized worker",
            SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = demo)
        )
    }

    @Test
    fun `training is a separate gate the server decision cannot bypass`() {
        // Activation is admin-granted, but training is the worker's own action. Even with both
        // server grants present, an untrained worker stays out -- the merge must not fill this in.
        val merged = SkillsExchangeViewModel.resolveWorkerPrivileges(
            row = profile(trainingDone = false),
            privileges = FirebaseService.WorkerPrivileges(kycStatus = "APPROVED", isActivated = true)
        )
        assertEquals("APPROVED", merged.workerKycStatus)
        assertTrue(merged.isWorkerActivated)
        assertFalse("training remains required", merged.trainingCompleted)
        assertFalse(SkillsExchangeViewModel.isWorkerAuthorized(authenticated = true, user = merged))
    }
}

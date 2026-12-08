package com.example.data

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * N6 / PAY-004 audit: no repository method may grant a worker privilege locally.
 *
 * The privilege fields `workerKycStatus`, `isWorkerActivated` and `trainingCompleted` decide whether a
 * worker sees the paid dashboard. N6 established that all three are server-owned: the admin callables
 * write `worker_kyc/{uid}.status` and `providers/{uid}.isActivated`, and the client reads them back
 * through `FirebaseService.fetchWorkerPrivileges` (read-only, upgrade-only, fail-closed).
 * `firestore.rules` denies any client write to the same fields via `touchesPrivilegedUserFields`.
 *
 * That leaves one hole the rules cannot close: a *local* write. The repository had four such methods —
 * `updateWorkerKycStatus`, `updateWorkerActivation`, `updateTrainingStatus` and
 * `approveMaterialAdvance` — each a plain `suspend fun` on the repository, each writing a grant into
 * Room with no authorization and no server call. All four had zero callers, which is precisely why they
 * survived review: a dead function raises no test failure and no compile error, and the next feature
 * that wanted to "just set" activation had a one-line path to doing it on the device.
 *
 * This test reads the source rather than the behaviour, because the defect is the *existence* of the
 * writer, not what any current caller does with it. It fails if a local grant writer is reintroduced.
 */
@RunWith(JUnit4::class)
class NoLocalPrivilegeGrantTest {

    private fun repositorySource(): String {
        // The unit-test working directory is the module root (app/), so resolve from there and fall
        // back to the repo root for IDE runs.
        val candidates = listOf(
            File("src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"),
            File("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt")
        )
        val file = candidates.firstOrNull { it.exists() }
        assertTrue(
            "could not locate SkillsExchangeRepository.kt from ${File(".").absolutePath}",
            file != null
        )
        return file!!.readText()
    }

    @Test
    fun `no repository method writes a privilege field to the local profile`() {
        val source = repositorySource()

        // Every local writer of a privilege field, by DAO call. `completeTraining` is deliberately not
        // in this list: it records training the worker actually completed for themselves, which is not
        // a grant of KYC approval or activation.
        val forbidden = listOf(
            "userProfileDao().updateWorkerKycStatus",
            "userProfileDao().updateWorkerActivation"
        )

        for (call in forbidden) {
            assertTrue(
                "a local privilege grant writer reappeared: $call. KYC and activation are server-owned " +
                    "(N6); read them back with FirebaseService.fetchWorkerPrivileges instead of writing them.",
                !source.contains(call)
            )
        }
    }

    @Test
    fun `the removed local writers stay removed`() {
        val source = repositorySource()
        for (name in listOf(
            "suspend fun updateWorkerKycStatus",
            "suspend fun updateWorkerActivation",
            "suspend fun updateTrainingStatus",
            "suspend fun approveMaterialAdvance"
        )) {
            assertTrue(
                "$name was reintroduced. Each of these granted a privilege (or marked money as sent) " +
                    "locally with no server call.",
                !source.contains(name)
            )
        }
    }
}

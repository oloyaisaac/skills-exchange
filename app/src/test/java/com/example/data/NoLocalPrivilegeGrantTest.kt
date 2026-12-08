package com.example.data

import java.io.File
import org.junit.Assert.assertEquals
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
    fun `KYC approval and activation have no unconditional local writer`() {
        val source = repositorySource()
        val live = source.lines()
            .filterNot { it.trimStart().startsWith("//") || it.trimStart().startsWith("*") }

        // KYC approval: no writer at all. It is granted only by `reviewWorkerApplication` writing
        // worker_kyc/{uid}.status, and read back through fetchWorkerPrivileges.
        assertTrue(
            "a local KYC writer reappeared. KYC approval is server-owned (N6).",
            live.none { it.contains("userProfileDao().updateWorkerKycStatus") }
        )

        // Activation: exactly one writer, and it must be gated. `activateWorker` is legitimately
        // reachable from the UI, so it is allowed to flip the local flag -- but only after refusing a
        // worker whose KYC status is not APPROVED. The gate is the whole security property: that value
        // is written by the server, so the worker cannot self-serve through it. If the gate is ever
        // removed, activation becomes one tap on the device.
        val writerLines = live.filter { it.contains("userProfileDao().updateWorkerActivation(") }
        assertEquals(
            "expected exactly one activation writer, found ${writerLines.size}: $writerLines",
            1,
            writerLines.size
        )
        assertTrue(
            "the activation writer must pass `true` -- a `false` write would be a revocation path " +
                "that no screen offers and no test covers",
            writerLines.single().contains("updateWorkerActivation(userId, true)")
        )
        assertTrue(
            "activateWorker must refuse a worker whose server-approved KYC status is not APPROVED. " +
                "Without this check the local flag is a self-service upgrade.",
            source.contains("if (userProfile.workerKycStatus != \"APPROVED\")")
        )
    }

    @Test
    fun `training completion is only written by the worker's own completion path`() {
        // `updateTrainingStatus(..., true)` is legitimate in exactly one place: `completeTraining`,
        // where the worker finished their own modules. `activateWorker` additionally requires KYC
        // APPROVED, so training alone cannot reach the dashboard.
        val source = repositorySource()
        val writerCall = "userProfileDao().updateTrainingStatus("
        val callLines = source.lines().filter {
            it.contains(writerCall) && !it.trimStart().startsWith("//") && !it.trimStart().startsWith("*")
        }
        assertEquals(
            "expected exactly one legitimate writer of training completion, found ${callLines.size}: $callLines",
            1,
            callLines.size
        )

        val completionFnIndex = source.indexOf("suspend fun completeTraining(")
        assertTrue("completeTraining must still exist", completionFnIndex >= 0)
        val writerIndex = source.indexOf(writerCall)
        val activationIndex = source.indexOf("suspend fun activateWorker(")
        assertTrue(
            "the training writer must live in completeTraining, not in activateWorker or later",
            writerIndex > completionFnIndex && (activationIndex < 0 || writerIndex < activationIndex)
        )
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

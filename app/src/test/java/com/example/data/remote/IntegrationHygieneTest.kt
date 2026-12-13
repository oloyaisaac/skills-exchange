package com.example.data.remote

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * R05 extras carried by the PRD (REM-033, REM-052) alongside the seven review findings.
 *
 * REM-033 — Airtel Money and card were selectable payment channels with no integration behind them:
 * choosing one wrote an escrow record claiming a provider that was never called.
 * REM-052 — the Africa's Talking client used to create `CoroutineScope(Dispatchers.IO).async(...)`
 * per call, so a cancelled screen kept the request alive. It is now suspend-only.
 *
 * Both are static assertions over source: they prove the shape of the code, not provider behaviour.
 */
@RunWith(JUnit4::class)
class IntegrationHygieneTest {

    private fun repoFile(relative: String): File {
        var dir: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(8) {
            val current = dir ?: error("$relative not found")
            val candidate = File(current, relative)
            if (candidate.exists()) return candidate
            dir = current.parentFile
        }
        throw AssertionError("$relative not found above ${System.getProperty("user.dir")}")
    }

    private fun read(relative: String): String = repoFile(relative).readText()

    @Test
    fun `only integrated payment channels can be selected`() {
        val source = read("app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt")
        assertTrue("MTN MoMo stays selectable", source.contains("Triple(\"MTN_MOMO\", \"MTN MoMo\""))
        assertFalse("Airtel has no integration", source.contains("Triple(\"AIRTEL_MONEY\""))
        assertFalse("card has no integration", source.contains("Triple(\"CARD\""))
    }

    @Test
    fun `mobile money dialog does not request provider PIN or initiate payments`() {
        val source = read("app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt")
        val dialog = source.substringAfter("// Mobile money is unavailable.")
            .substringBefore("// WORKER EMERGENCY ADD-ON DIALOG")
        assertFalse("provider PIN must never be requested", dialog.contains("OutlinedTextField("))
        assertFalse("opening the dialog must not imply a prompt was dispatched", dialog.contains("Prompt dispatched"))
        assertFalse("the unavailable dialog must not initiate collection", dialog.contains("onInitiateMobileMoneyPayment("))
        assertTrue("the request remains disabled", dialog.contains("enabled = false"))

        // THE PIN WARNING moved to `strings.xml` with the rest of the UI copy (Req 45). Asserting the
        // English text against the Kotlin file was always a proxy: what this test cares about is that the
        // dialog TELLS the user not to enter their PIN in the app, and after localisation that sentence
        // lives in a resource. Following it to the resource is the honest assertion -- searching only the
        // Kotlin would now pass or fail for a reason unrelated to the safety property, and deleting the
        // check would remove the protection entirely.
        //
        // It checks BOTH halves, so neither can be removed silently: the dialog must still reference the
        // resource, and the resource must still contain the warning.
        assertTrue(
            "the dialog must still render the PIN warning",
            dialog.contains("stringResource(R.string.escrow_if_a_payment_request_is_available)")
        )
        val strings = read("app/src/main/res/values/strings.xml")
        val warning = strings.substringAfter("name=\"escrow_if_a_payment_request_is_available\"")
            .substringBefore("</string>")
        assertTrue("users are warned not to enter their PIN", warning.contains("never in this app"))
        assertTrue("the user is told no prompt was sent", warning.contains("No prompt has been sent"))
    }

    @Test
    fun `wallet surfaces do not infer held or released money from local job totals`() {
        val sheet = read("app/src/main/java/com/example/ui/components/AccountCenterSheets.kt")
            .substringAfter("fun EscrowWalletSheet(").substringBefore("/** AUDIT FIX (M1)")
        val drawer = read("app/src/main/java/com/example/ui/components/NavigationDrawer.kt")
        val dashboard = read("app/src/main/java/com/example/ui/components/FreelancerDashboardView.kt")
        assertTrue(sheet.contains("unavailable pending reconciliation"))
        assertFalse(sheet.contains("grandTotal"))
        assertFalse(drawer.contains("Escrow held:"))
        assertFalse(dashboard.contains("releasedJobs.sumOf"))
        assertFalse(dashboard.contains("pendingEscrowJobs.sumOf"))
        assertTrue(dashboard.contains("Awaiting reconciliation"))
    }

    /**
     * REM-026 (2026-11-24): `releaseEscrowToWorker` was removed from the forbidden list, deliberately.
     *
     * The original rule forbade all three names for one reason: while payouts were unsafe, the client
     * should not be able to request one at all. For `releaseEscrowToWorker` that reasoning no longer
     * holds, because the gate moved to where it can actually be enforced:
     *
     *   `functions/src/index.ts` sets `OUTBOUND_PAYOUTS_ENABLED = false` and every release path calls
     *   `requireOutboundPayoutsEnabled()`, which throws `failed-precondition`. Turning it on without
     *   first fixing the pre-provider reservation fails `check_payout_enablement.mjs` in CI.
     *
     * A client-side ban was never the thing stopping a payout -- the wrapper it forbade was a
     * hard-coded `Pair(false, "...")` that could not succeed, so the ban protected an outage rather
     * than a user. With the server refusing on its own, the client should *ask*: the resident gets the
     * server's real sentence ("temporarily unavailable pending safety review") instead of a permanent,
     * unexplained failure they can do nothing about.
     *
     * `createMoMoCollection` and `getMoMoCollectionStatus` stay forbidden: those were genuinely replaced
     * by different callables (`initiateMoMoCollection`, `reconcileMoMoCollection`), and calling the old
     * names would be calling handlers that no longer exist.
     */
    @Test
    fun `collection status does not call replaced handlers`() {
        val source = read("app/src/main/java/com/example/data/remote/FirebaseService.kt")
        for (name in listOf("createMoMoCollection", "getMoMoCollectionStatus")) {
            assertFalse("$name must not be called", Regex("getHttpsCallable\\s*\\(\\s*\"$name\"").containsMatchIn(source))
        }
    }

    @Test
    fun `escrow release goes through the contracted callable, not a local stub`() {
        // The regression this pins: the wrapper returned a constant and never called anything, so no
        // payout could ever be requested and the worker was never paid.
        val source = read("app/src/main/java/com/example/data/remote/FirebaseService.kt")
        assertTrue(
            "releaseEscrowToWorker must actually call its callable",
            Regex("getHttpsCallable\\s*\\(\\s*\"releaseEscrowToWorker\"").containsMatchIn(source)
        )
    }

    @Test
    fun `wallet safety gates do not call older cashout or refund handlers`() {
        val source = read("app/src/main/java/com/example/data/remote/ServerWalletService.kt")
        for (name in listOf("requestWalletCashout", "cancelWalletCashout", "getRefundStatus")) {
            assertFalse("$name must not be called", Regex("call\\s*\\(\\s*\"$name\"").containsMatchIn(source))
        }
    }

    @Test
    fun `the resident-facing refund path is the read-only callable, not the refreshing one`() {
        // The pin above stops `getRefundStatus` being called; on its own that left a resident unable to
        // check money they had been told would be returned. The answer is a SEPARATE callable that only
        // reads, and the distinction is the whole safety property: `getRefundStatus` refreshes, which can
        // settle escrow. If somebody ever merges the two, or points this back at the refreshing name,
        // this fails.
        val source = read("app/src/main/java/com/example/data/remote/ServerWalletService.kt")
        assertTrue(
            "readRefundStatus must actually call its callable",
            Regex("call\\s*\\(\\s*\"readRefundStatus\"").containsMatchIn(source)
        )
        // And the read-only function must not delegate to the refreshing callable. Checked over the
        // FUNCTION BODY only: the KDoc above it necessarily names `getRefundStatus` to explain the
        // difference, and a source scan that cannot tell prose from code would fail on the explanation.
        val body = source.substringAfter("suspend fun readRefundStatus", "")
            .substringBefore("\n    }")
        assertFalse(
            "readRefundStatus must not delegate to the refreshing callable",
            body.contains("getRefundStatus")
        )
    }

    @Test
    fun `the refund lookup asks the server by job id instead of guessing a refund id`() {
        // REM-027. `readRefundStatusForJob` used to build `"REFUND-\$jobId"` itself and read that
        // document. That was correct only while one job could hold one refund. A partial refund
        // followed by the rest is now two documents whose ids carry the amount and the attempt, so a
        // guessed id returns `not-found` -- and the screen renders that as "no refund" for money that
        // is on its way back. The job is the only thing the resident knows, so the server resolves it.
        val repository = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt")
        val call = repository.substringAfter("suspend fun readRefundStatusForJob", "")
            .substringBefore("\n    }")
        assertTrue(
            "the job-scoped read must call readJobRefundStatus",
            call.contains("readJobRefundStatus")
        )
        assertFalse(
            "the client must not derive a refund id",
            call.contains("\"REFUND-\$jobId\"")
        )
    }

    @Test
    fun `the seeded demo jobs do not claim an unsupported provider`() {
        val source = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt")
        assertFalse(
            "seeded jobs must not claim Airtel Money payments",
            source.contains("paymentChannel = \"AIRTEL_MONEY\"")
        )
    }

    @Test
    fun `the Africa's Talking client is suspend-only`() {
        val source = read("app/src/main/java/com/example/data/remote/AfricaTalkingService.kt")
        assertFalse("no ad-hoc coroutine scopes", source.contains("CoroutineScope("))
        assertTrue("sendOtp is a suspend function", source.contains("suspend fun sendOtp("))
        assertTrue("verifyOtp is a suspend function", source.contains("suspend fun verifyOtp("))
    }

    @Test
    fun `every integration client goes through the typed callable contracts`() {
        val clients = listOf(
            "app/src/main/java/com/example/data/remote/AfricaTalkingService.kt",
            "app/src/main/java/com/example/data/remote/FirebaseService.kt",
            "app/src/main/java/com/example/data/remote/GeminiAudioTranscriptionService.kt",
            "app/src/main/java/com/example/data/remote/GeminiMapsGroundingService.kt",
            "app/src/main/java/com/example/data/remote/PushTokenRegistrar.kt"
        )
        for (client in clients) {
            val source = read(client)
            if (!source.contains("getHttpsCallable")) continue
            assertTrue("$client must validate its payload", source.contains("CallableContracts.payload"))
            assertEquals(
                "$client must not build a raw map payload",
                false,
                source.contains(".call(mapOf")
            )
        }
    }
}

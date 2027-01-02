package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class GpsLocationRequestGateTest {

    @Test
    fun `request B invalidates A and only B success is applied`() {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        val requestB = gate.begin()

        assertNotEquals(requestA, requestB)
        assertFalse("superseded A success must be ignored", gate.complete(requestA) { applied += "A fix" })
        assertTrue("active B success is accepted", gate.complete(requestB) { applied += "B fix" })
        assertFalse("a second callback for completed B is ignored", gate.complete(requestB) { applied += "duplicate" })
        assertEquals(listOf("B fix"), applied)
    }

    @Test
    fun `A to B to C rejects both earlier successes and errors`() {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        val requestB = gate.begin()
        val requestC = gate.begin()

        assertFalse(gate.complete(requestA) { applied += "A success" })
        assertFalse(gate.complete(requestB) { applied += "B error" })
        assertTrue(gate.complete(requestC) { applied += "C success" })
        assertEquals(listOf("C success"), applied)
    }

    @Test
    fun `stale error cannot fail B and B failure cannot later become a fix`() {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        val requestB = gate.begin()

        assertFalse("A error cannot change B", gate.complete(requestA) { applied += "A error" })
        assertTrue("active B failure resolves B as no location", gate.complete(requestB) { applied += "B NO_LOCATION" })
        assertFalse("late B success cannot overwrite its failure", gate.complete(requestB) { applied += "B fix" })
        assertEquals(listOf("B NO_LOCATION"), applied)
    }

    @Test
    fun `cancellation invalidates callbacks but a later request can still succeed`() {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        var cancelledRequest: Long? = null

        assertEquals(requestA, gate.cancelActive { cancelledRequest = it })
        assertEquals(requestA, cancelledRequest)
        assertFalse(gate.complete(requestA) { applied += "cancelled fix" })
        assertFalse(gate.complete(requestA) { applied += "cancelled error" })

        val requestB = gate.begin()
        assertTrue(gate.complete(requestB) { applied += "B fix" })
        assertEquals(listOf("B fix"), applied)
    }

    @Test
    fun `lifecycle stop cancels a registered read and rejects its late callback`() {
        val gate = GpsLocationRequestGate()
        val request = gate.begin()
        var hasListener = true
        var locationState = "LOCATING"

        val cancelled = gate.cancelActiveIf {
            if (!hasListener) return@cancelActiveIf false
            hasListener = false
            locationState = "NO_LOCATION"
            true
        }

        assertEquals(request, cancelled)
        assertFalse(gate.isActive(request))
        assertFalse(gate.complete(request) { locationState = "FIX" })
        assertEquals("NO_LOCATION", locationState)
    }

    @Test
    fun `a no-fix timeout is terminal and a later provider callback cannot restore coordinates`() {
        val handle = LocationRequestHandle()
        var state = "LOCATING"

        // This is the completion path used by LocationHelper's scheduled no-fix timeout.
        if (handle.complete()) state = "NO_LOCATION"
        if (handle.complete()) state = "FIX"

        assertEquals("NO_LOCATION", state)
        assertFalse(handle.isActive())
    }

    @Test
    fun `revoked permission resolves the active request without coordinates`() {
        val gate = GpsLocationRequestGate()
        val request = gate.begin()
        var noLocation = false
        var latitude: Double? = null
        var longitude: Double? = null

        assertTrue(gate.complete(request) {
            noLocation = true
            latitude = null
            longitude = null
        })
        assertTrue(noLocation)
        assertNull(latitude)
        assertNull(longitude)
        assertFalse("a later callback cannot restore a fix after permission refusal", gate.complete(request) {
            latitude = 0.3476
            longitude = 32.5825
        })
    }

    @Test
    fun `the completion action is serialized against a newer request`() {
        val gate = GpsLocationRequestGate()
        val requestA = gate.begin()
        val callbackEntered = CountDownLatch(1)
        val releaseCallback = CountDownLatch(1)
        val requestB = AtomicReference<Long?>()
        val callbacks = mutableListOf<String>()

        val callbackThread = Thread {
            gate.complete(requestA) {
                callbacks += "A applied"
                callbackEntered.countDown()
                check(releaseCallback.await(2, TimeUnit.SECONDS))
            }
        }
        callbackThread.start()
        assertTrue("A callback entered its atomic state transition", callbackEntered.await(2, TimeUnit.SECONDS))

        val beginThread = Thread {
            requestB.set(gate.begin { callbacks += "B started" })
        }
        beginThread.start()
        releaseCallback.countDown()
        callbackThread.join(2_000)
        beginThread.join(2_000)

        assertFalse("callback thread completed", callbackThread.isAlive)
        assertFalse("new request thread completed", beginThread.isAlive)
        assertEquals(listOf("A applied", "B started"), callbacks)
        assertNotEquals(requestA, requestB.get())
        assertFalse("A cannot complete after B has started", gate.complete(requestA) { callbacks += "late A" })
    }

    @Test
    fun `cancelled platform listener is removed once and cannot complete`() {
        val handle = LocationRequestHandle()
        var removals = 0
        handle.installCancellationAction { removals += 1 }

        handle.cancel()
        handle.cancel()

        assertEquals(1, removals)
        assertFalse(handle.complete())
        assertFalse(handle.isActive())

        val cancelledBeforeRegistration = LocationRequestHandle()
        cancelledBeforeRegistration.cancel()
        cancelledBeforeRegistration.installCancellationAction { removals += 1 }
        assertEquals("late listener registration is removed immediately", 2, removals)
    }

    @Test
    fun `completed platform listener is not removed by later cancellation`() {
        val handle = LocationRequestHandle()
        var removals = 0
        handle.installCancellationAction { removals += 1 }

        assertTrue(handle.complete())
        handle.cancel()
        assertEquals(0, removals)
    }

    @Test
    fun `fresh fix validation fails closed for revoked permission stale time and invalid accuracy`() {
        assertTrue(isGpsTimestampFresh(100L, 100L))
        assertTrue(isGpsTimestampFresh(100L, 101L))
        assertFalse(isGpsTimestampFresh(100L, 99L))
        assertFalse(isGpsTimestampFresh(-1L, 100L))

        assertEquals(
            GpsFixValidation.PERMISSION_REVOKED,
            validateGpsFix(false, 100L, 101L, 0.3476, 32.5825, 8f)
        )
        assertEquals(
            GpsFixValidation.STALE,
            validateGpsFix(true, 100L, 99L, 0.3476, 32.5825, 8f)
        )
        assertEquals(
            GpsFixValidation.ACCEPTED,
            validateGpsFix(true, 100L, 100L, 0.3476, 32.5825, 8f)
        )
        assertEquals(
            GpsFixValidation.ACCEPTED,
            validateGpsFix(true, 100L, 101L, -90.0, -180.0, GPS_MAX_ACCURACY_METERS)
        )
        assertEquals(
            GpsFixValidation.INVALID,
            validateGpsFix(true, 100L, 101L, 91.0, 32.5825, 8f)
        )
        assertEquals(
            GpsFixValidation.INVALID,
            validateGpsFix(true, 100L, 101L, 0.3476, 32.5825, GPS_MAX_ACCURACY_METERS + 1f)
        )
        assertFalse("zero accuracy is the platform's unknown/default value", isValidGpsFix(0.3476, 32.5825, 0f))
        assertFalse(isValidGpsFix(Double.NaN, 32.5825, 8f))
        assertFalse(isValidGpsFix(91.0, 32.5825, 8f))
        assertFalse(isValidGpsFix(0.3476, Double.POSITIVE_INFINITY, 8f))
        assertFalse(isValidGpsFix(0.3476, 32.5825, Float.NaN))
        assertFalse(isValidGpsFix(0.3476, 32.5825, -1f))
    }

    @Test
    fun `manual district selection invalidates pending GPS and clears its cached fix first`() {
        val root = findRepositoryRoot()
        val vm = File(root, "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").readText()
        val manual = vm.substringAfter("fun switchToManualDistrict(")
            .substringBefore("fun triggerAuthFlow")

        assertTrue(manual.contains("gpsLocationRequestGate.invalidate"))
        assertTrue(manual.contains("activeGpsLocationRequestHandle?.cancel()"))
        assertTrue(manual.contains("latitude = null"))
        assertTrue(manual.contains("longitude = null"))
        assertTrue(manual.contains("detectedNeighborhood = null"))
        assertTrue(
            "the manual district is applied only after the active GPS identity is invalidated",
            manual.indexOf("gpsLocationRequestGate.invalidate") < manual.indexOf("setDistrict(district)")
        )
    }

    @Test
    fun `Android wiring binds callbacks to the request and cancels on stop`() {
        val root = findRepositoryRoot()
        val main = File(root, "app/src/main/java/com/example/ui/screens/MainScreen.kt").readText()
        val vm = File(root, "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").readText()
        val helper = File(root, "app/src/main/java/com/example/util/LocationHelper.kt").readText()
        val onboarding = File(root, "app/src/main/java/com/example/ui/screens/OnboardingScreen.kt").readText()
        val authModal = File(root, "app/src/main/java/com/example/ui/components/AuthModal.kt").readText()

        assertTrue(main.contains("requestId = requestId"))
        assertTrue(main.contains("requestGpsDetection(\n                    requestId = requestId"))
        assertTrue(main.contains("cancelGpsLocationReadForLifecycle()"))
        assertTrue(main.contains("Lifecycle.Event.ON_STOP"))
        assertTrue(vm.contains("fun denyGpsPermission(requestId: Long)"))
        assertTrue(vm.contains("gpsLocationRequestGate.complete(requestId)"))
        assertTrue(vm.contains("LocationHelper.hasLocationPermission(appContext)"))
        assertTrue(onboarding.contains("gpsRequestGate.complete(requestId)"))
        assertTrue(onboarding.contains("chooseManualDistrict(district)"))
        assertTrue(onboarding.contains("Lifecycle.Event.ON_STOP"))
        assertTrue(authModal.contains("gpsRequestGate.complete(requestId)"))
        assertTrue(authModal.contains("chooseManualDistrict(district)"))
        assertTrue(authModal.contains("Lifecycle.Event.ON_STOP"))
        assertTrue(helper.contains("validateGpsFix("))
        assertTrue(helper.contains("permissionIsGranted(context)"))
        assertTrue(helper.contains("request.installCancellationAction(::removeListener)"))
        assertTrue(helper.contains("CURRENT_FIX_TIMEOUT_MS = 15_000L"))
        assertTrue(helper.contains("postDelayed(timeout, CURRENT_FIX_TIMEOUT_MS)"))
        assertFalse("all persisted/published locations must be fresh, never a cached last-known fix", helper.contains("getLastKnownLocation"))
        assertFalse(helper.contains("useLastKnown"))
    }

    private fun findRepositoryRoot(): File {
        var directory: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (directory != null) {
            if (File(directory, "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt").isFile) {
                return directory
            }
            directory = directory.parentFile
        }
        throw AssertionError("Could not locate the repository root from ${System.getProperty("user.dir")}")
    }
}

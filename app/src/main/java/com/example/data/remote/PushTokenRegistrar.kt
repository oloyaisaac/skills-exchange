package com.example.data.remote

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * R05-P2-02: register this device's FCM token with the backend.
 *
 * Before this class existed the client logged the token and dropped it (`sendTokenToServer` only
 * wrote a log line), so the backend had no per-device address and could only broadcast to a topic.
 * Now every token is validated, then sent to the `registerPushToken` callable, which stores it under
 * the *authenticated* uid — the client never chooses whose account the device belongs to.
 *
 * The token itself is a credential: it is never written to logcat. Failures are logged by exception
 * type only, with the token redacted to its last six characters.
 */
object PushTokenRegistrar {

    /** Server callable that stores the token for `context.auth.uid`. */
    const val CALLABLE = "registerPushToken"

    private const val TAG = "PushTokenRegistrar"

    /**
     * FCM registration tokens are URL-safe base64-ish plus a `:` separator, e.g.
     * `fM1x...:APA91bH...`. Anything shorter than 20 characters is not a real token; anything
     * longer than 1024 is not one either, so it is refused before it reaches the network.
     */
    private val TOKEN_PATTERN = Regex("^[A-Za-z0-9_.:\\-]{20,1024}$")


    /** True only for a string shaped like an FCM registration token. */
    fun isWellFormed(token: String?): Boolean = token != null && TOKEN_PATTERN.matches(token)

    /** The exact payload sent to [CALLABLE]; null when the token must not be sent at all. */
    fun payloadFor(token: String, platform: String = "android"): Map<String, Any>? =
        if (!isWellFormed(token)) null else mapOf("token" to token, "platform" to platform)

    /** Log-safe form of a token: enough to correlate builds, not enough to spoof a device. */
    fun redacted(token: String?): String = when {
        token.isNullOrEmpty() -> "<none>"
        token.length <= 8 -> "***"
        else -> "***" + token.takeLast(6)
    }

    /**
     * Sends [token] to the backend. Returns true only when the callable call completed and the
     * server acknowledged it.
     */
    suspend fun register(token: String, notificationsAllowed: Boolean? = null): Boolean {
        val payload = payloadFor(token)
        if (payload == null) {
            Log.w(TAG, "Refusing to register a malformed device token")
            return false
        }
        val signedIn = try {
            FirebaseAuth.getInstance().currentUser != null
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            false
        }
        if (!signedIn) {
            // Not an error: the token is refreshed on the next sign-in via registerCurrentToken().
            Log.d(TAG, "No signed-in account; device token not registered yet")
            return false
        }
        return try {
            val result = FirebaseFunctions.getInstance()
                .getHttpsCallable(CALLABLE)
                .call(
                    // R05-P2-06: the payload is validated against the typed contract first.
                    CallableContracts.payload(
                        CALLABLE,
                        "token" to token,
                        "platform" to payload["platform"] as? String,
                        "notificationsAllowed" to notificationsAllowed
                    )
                )
                .await()
            val acknowledged = (result.data as? Map<*, *>)?.get("success") == true
            Log.d(TAG, "Registered device token ${redacted(token)} (acknowledged=$acknowledged)")
            acknowledged
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Log.w(TAG, "Device token registration failed (${error::class.java.simpleName})")
            false
        }
    }

    /**
     * Registers [token] inside the CALLER's scope.
     *
     * REM-052: this used to own a `CoroutineScope(SupervisorJob() + Dispatchers.IO)` of its own --
     * a scope created on first touch, never cancelled, existing only to turn `register` (suspend)
     * into fire-and-forget. That is the ad-hoc-scope defect exactly: work launched there outlives
     * every screen and survives a sign-out mid-flight, so a token belonging to the account that
     * just left could be written to the account that just arrived. It also made the work
     * untestable, because there is no way to await a scope nobody holds.
     *
     * Taking the caller's scope is not a workaround for that: it is the fix. A ViewModel passes
     * `viewModelScope`, so the call is cancelled with the screen that started it; cancellation
     * propagates instead of being absorbed; and a test can pass a scope it controls.
     */
    fun registerInBackground(token: String, scope: CoroutineScope, notificationsAllowed: Boolean? = null) {
        scope.launch { register(token, notificationsAllowed) }
    }

    /** Fetches the current token and registers it; safe to call before sign-in. */
    fun registerCurrentToken(scope: CoroutineScope, notificationsAllowed: Boolean? = null) {
        try {
            SkillsExchangeMessagingService.getToken { token ->
                if (token != null) registerInBackground(token, scope, notificationsAllowed)
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Log.w(TAG, "Could not read the device token (${error::class.java.simpleName})")
        }
    }
}

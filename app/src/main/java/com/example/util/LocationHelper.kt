package com.example.util

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.core.content.ContextCompat
import java.util.Locale

data class DeviceLocationResult(
    val latitude: Double,
    val longitude: Double,
    /**
     * R13-P2-01: null when the coordinates are real but no place name could be resolved for them.
     * A real fix and a named place are two different facts; conflating them is how a fabricated
     * "Sunnyside District" became a stored district. Callers must handle null by keeping whatever
     * the user chose and asking them to confirm, never by substituting a default place.
     */
    val neighborhoodName: String?,
    val accuracy: Float,
    val isRealGps: Boolean,
    /** Monotonic timestamp from the accepted device fix; use it for short-lived caller-specific distance only. */
    val fixElapsedRealtimeNanos: Long
)

object LocationHelper {

    private const val CURRENT_FIX_TIMEOUT_MS = 15_000L

    fun hasLocationPermission(context: Context): Boolean {
        val fineLocation = hasFineLocationPermission(context)
        val coarseLocation = ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        return fineLocation || coarseLocation
    }

    private fun hasFineLocationPermission(context: Context): Boolean =
        ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

    private fun permissionIsGranted(context: Context): Boolean = try {
        hasLocationPermission(context)
    } catch (_: Exception) {
        false
    }

    @SuppressLint("MissingPermission")
    fun getCurrentLocation(
        context: Context,
        onLocationReceived: (DeviceLocationResult) -> Unit,
        onError: (String) -> Unit
    ): LocationRequestHandle {
        val request = LocationRequestHandle()

        fun finishError(message: String) {
            if (request.complete()) onError(message)
        }

        if (!permissionIsGranted(context)) {
            finishError("Location permission not granted. Your position is unknown.")
            return request
        }

        val locationManager = try {
            context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        } catch (_: Exception) {
            null
        }
        if (locationManager == null) {
            finishError("Location manager unavailable. Your position is unknown.")
            return request
        }

        val isGpsEnabled: Boolean
        val isNetworkEnabled: Boolean
        try {
            isGpsEnabled = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
            isNetworkEnabled = locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
        } catch (_: SecurityException) {
            finishError(
                if (permissionIsGranted(context)) "Could not read your position. Your position is unknown."
                else "Location permission was revoked. Your position is unknown."
            )
            return request
        } catch (_: Exception) {
            finishError("Could not check location services. Your position is unknown.")
            return request
        }

        if (!isGpsEnabled && !isNetworkEnabled) {
            // R10-P2-05: no invented fix. The old fallback returned Kampala city-centre coordinates
            // with a district name and a plausible accuracy, so an SOS could carry a location the
            // phone never had. Unknown location is reported as unknown.
            finishError("Location services are off, so your position is unknown. Turn them on, or type your district.")
            return request
        }

        // Always request a new provider fix. A cached point can belong to another trip and must
        // never be relabelled as current for a profile, dispatch pin, or availability publication.
        // The elapsed-realtime clock is monotonic and cannot be made fresh by a device wall-clock edit.
        val requestStartedAtNanos = SystemClock.elapsedRealtimeNanos()
        val callbackHandler = Handler(Looper.getMainLooper())
        var listener: LocationListener? = null
        var timeoutRunnable: Runnable? = null
        fun removeListener() {
            timeoutRunnable?.let(callbackHandler::removeCallbacks)
            val current = listener ?: return
            try {
                locationManager.removeUpdates(current)
            } catch (_: Exception) {
                // The request is already invalidated locally; a provider refusing removal cannot
                // make a callback current again because the handle and generation gate both close it.
            }
        }
        fun finishListenerError(message: String) {
            if (!request.complete()) {
                removeListener()
                return
            }
            removeListener()
            onError(
                if (permissionIsGranted(context)) message
                else "Location permission was revoked. Your position is unknown."
            )
        }
        timeoutRunnable = Runnable {
            finishListenerError("A current position could not be read. Your location is unknown.")
        }

        val locationListener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                deliverLocation(
                    context = context,
                    request = request,
                    location = location,
                    requestStartedAtNanos = requestStartedAtNanos,
                    onLocationReceived = onLocationReceived,
                    onError = onError,
                    removeUpdates = ::removeListener
                )
            }

            override fun onProviderDisabled(provider: String) {
                finishListenerError("Location services were turned off. Your position is unknown.")
            }

            override fun onProviderEnabled(provider: String) = Unit

            @Deprecated("Deprecated in Java")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
        }
        listener = locationListener
        request.installCancellationAction(::removeListener)
        if (!request.isActive()) return request

        val hasFinePermission = try {
            hasFineLocationPermission(context)
        } catch (_: Exception) {
            false
        }
        val provider = when {
            isGpsEnabled && hasFinePermission -> LocationManager.GPS_PROVIDER
            isNetworkEnabled -> LocationManager.NETWORK_PROVIDER
            else -> {
                finishError("No permitted location provider is available. Your position is unknown.")
                return request
            }
        }
        try {
            locationManager.requestSingleUpdate(provider, locationListener, callbackHandler.looper)
            // A provider can remain silent indefinitely when no fix is available. Resolve that
            // state visibly rather than leaving the UI in a perpetual "locating" state.
            val timeout = checkNotNull(timeoutRunnable)
            if (!callbackHandler.postDelayed(timeout, CURRENT_FIX_TIMEOUT_MS)) {
                finishListenerError("A current position could not be read. Your location is unknown.")
            }
            // Cancellation can race registration or timeout scheduling. Remove again after both if
            // the owner cancelled while LocationManager or Handler was accepting the request.
            if (!request.isActive()) removeListener()
        } catch (_: SecurityException) {
            finishListenerError("Could not read your position. Your position is unknown.")
        } catch (_: Exception) {
            finishListenerError("Could not read your position. Your position is unknown.")
        }
        return request
    }

    private fun deliverLocation(
        context: Context,
        request: LocationRequestHandle,
        location: Location,
        requestStartedAtNanos: Long,
        onLocationReceived: (DeviceLocationResult) -> Unit,
        onError: (String) -> Unit,
        removeUpdates: () -> Unit = {}
    ) {
        if (!request.complete()) {
            removeUpdates()
            return
        }
        removeUpdates()
        when (validateGpsFix(
            permissionGranted = permissionIsGranted(context),
            requestStartedAtNanos = requestStartedAtNanos,
            fixElapsedRealtimeNanos = location.elapsedRealtimeNanos,
            latitude = location.latitude,
            longitude = location.longitude,
            accuracyMeters = location.accuracy
        )) {
            GpsFixValidation.ACCEPTED -> Unit
            GpsFixValidation.PERMISSION_REVOKED -> {
                onError("Location permission was revoked. Your position is unknown.")
                return
            }
            GpsFixValidation.STALE -> {
                onError("A current position could not be read. Your location is unknown.")
                return
            }
            GpsFixValidation.INVALID -> {
                onError("A valid current position could not be read. Your location is unknown.")
                return
            }
        }

        val neighborhood = resolveNeighborhoodName(context, location.latitude, location.longitude)
        // Reverse geocoding may take time. Recheck permission immediately before exposing the fix.
        if (!permissionIsGranted(context)) {
            onError("Location permission was revoked. Your position is unknown.")
            return
        }
        onLocationReceived(
            DeviceLocationResult(
                latitude = location.latitude,
                longitude = location.longitude,
                neighborhoodName = neighborhood,
                accuracy = location.accuracy,
                isRealGps = true,
                fixElapsedRealtimeNanos = location.elapsedRealtimeNanos
            )
        )
    }

    fun resolveNeighborhoodName(context: Context, lat: Double, lng: Double): String? {
        return try {
            if (Geocoder.isPresent()) {
                val geocoder = Geocoder(context, Locale.getDefault())
                val addresses: List<Address>? = geocoder.getFromLocation(lat, lng, 1)
                if (!addresses.isNullOrEmpty()) {
                    val addr = addresses[0]
                    val subLocality = addr.subLocality ?: addr.locality ?: addr.subAdminArea ?: addr.featureName
                    if (!subLocality.isNullOrBlank()) {
                          // OBS-001: this used to bake the word "District" into the stored value,
                          // which is how "Nakawa District District" reached a real screen -- the
                          // drawer then appended the classifier a second time. The classifier is a
                          // presentation concern, so it is no longer persisted; the raw place name is
                          // stored and DistrictVocabulary.displayName() renders it.
                          return subLocality.trim()
                    }
                }
            }
            // R13-P2-01: the geocoder not knowing the name is not the same as the place being a real
            // district. This used to answer "Sunnyside District", a plausible-looking name that the
            // ViewModel stored as the user's district and posted with their job. A wrong district
            // routes work to the wrong neighbourhood and looks like a genuine choice afterwards,
            // which is worse than no district at all -- the caller can ask the user, but it cannot
            // tell a fabricated answer from a real one.
            null
        } catch (e: Exception) {
            null
        }
    }

    fun openLocationSettingsIntent(context: Context): Intent {
        return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
    }
}

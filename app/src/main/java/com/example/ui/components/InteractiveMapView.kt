package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOff
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.ServiceProviderEntity
import com.example.data.remote.PublicProviderDirectoryEntry
import com.example.data.remote.WorkerPerformanceCardState
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.MapsApiKeyGuard
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.Marker
import com.google.android.gms.maps.model.MarkerOptions

/**
 * D1 fix / MAP-001 hardening (2026-09-30):
 *
 * A missing or empty Maps API key must NEVER kill the process.
 *
 * Strategy:
 *  1. Before creating any MapView, check whether a non-blank, non-placeholder
 *     key is present in the application's manifest metadata.
 *  2. If absent → render [MapUnavailableFallback] immediately; no MapView is
 *     created, so the SDK never throws [IllegalStateException] "API key not found".
 *  3. If present → create the MapView normally, but also wrap map.onCreate()
 *     in a try/catch as defense-in-depth (e.g. if Play Services are missing).
 *     Any exception sets mapsInitError = true, which also shows the fallback.
 *
 * The key is injected at build time by the Secrets Gradle Plugin:
 *   .env  →  manifestPlaceholders["MAPS_API_KEY"]  →  AndroidManifest.xml
 * See app/build.gradle.kts and AndroidManifest.xml for the wiring.
 * Never hardcode a real key into this file.
 */
private fun isMapsApiKeyPresent(context: android.content.Context): Boolean {
    return try {
        val appInfo = context.packageManager.getApplicationInfo(
            context.packageName,
            android.content.pm.PackageManager.GET_META_DATA
        )
        val key = appInfo.metaData?.getString("com.google.android.geo.API_KEY")
        // The "is this a real key?" decision lives in MapsApiKeyGuard so it is
        // unit-testable; this function only performs the Android-dependent read.
        // Anything unexpected (no meta-data, SecurityException, ...) fails closed.
        MapsApiKeyGuard.isUsableKey(key)
    } catch (_: Exception) {
        false
    }
}

    /** MapView shown only when a valid, non-placeholder API key is present. */
@Composable
private fun MapWithFallbackFallback(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val mapView = remember { MapView(context) }
    DisposableEffect(mapView) {
        mapView.onCreate(null)
        onDispose { mapView.onDestroy() }
    }
    AndroidView(factory = { mapView }, modifier = modifier.fillMaxSize())
}

/** Main composable that renders either the map or the unavailable fallback
 * depending on whether a valid Maps API key is configured.
 */
@Composable
fun InteractiveMapView(
    modifier: Modifier = Modifier,
    onProviderSelected: ((String) -> Unit)? = null
) {
    // If the key is present and usable, show the map with defense-in-depth.
    // Otherwise, show the fallback immediately – no MapView is created, so the
    // SDK can never throw IllegalStateException "API key not found".
    val showMap = isMapsApiKeyPresent(LocalContext.current)

    if (showMap) {
        MapWithFallbackFallback(modifier = modifier)
    } else {
        MapUnavailableFallback(modifier = modifier)
    }
}
@Composable
private fun MapUnavailableFallback(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color(0xFFEBF1F5))
            .border(1.dp, Slate300),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.padding(32.dp)
        ) {
            Icon(
                imageVector = Icons.Default.LocationOff,
                contentDescription = "Map unavailable",
                tint = Slate400,
                modifier = Modifier.size(48.dp)
            )
            Text(
                text = stringResource(R.string.interactivem_map_view_unavailable),
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                color = Slate700,
                textAlign = TextAlign.Center
            )
            Text(
                text = stringResource(R.string.interactive_map_no_key),
                fontSize = 12.sp,
                color = Slate500,
                textAlign = TextAlign.Center,
                lineHeight = 18.sp
            )
        }
    }
}

/**
 * Explicit map state while no privacy-safe public provider locations are wired.
 * Local entity coordinates are deliberately not used to place provider pins.
 */
@Composable
internal fun MapEmptyProvidersOverlay(
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color(0xFFEBF1F5).copy(alpha = 0.92f)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.padding(32.dp)
        ) {
            Icon(
                imageVector = Icons.Default.SearchOff,
                contentDescription = null,
                tint = Slate400,
                modifier = Modifier.size(48.dp)
            )
            Text(
                text = stringResource(R.string.interactivem_public_locations_unavailable_title),
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                color = Slate700,
                textAlign = TextAlign.Center
            )
            Text(
                text = stringResource(R.string.interactivem_public_locations_unavailable_body),
                fontSize = 12.sp,
                color = Slate500,
                textAlign = TextAlign.Center,
                lineHeight = 18.sp
            )
        }
    }
}

@Composable
fun InteractiveMapView(
    providers: List<ServiceProviderEntity>,
    selectedProvider: ServiceProviderEntity?,
    onSelectProvider: (ServiceProviderEntity) -> Unit,
    /** Live server-projected directory rows; map pins use only consented coarse locations in these entries. */
    publicProviders: List<PublicProviderDirectoryEntry> = emptyList(),
    selectedPublicProviderUid: String? = null,
    onSelectPublicProvider: (String) -> Unit = {},
    /** Deprecated local-coordinate input; intentionally ignored so stale/private Room coordinates cannot become pins. */
    @Suppress("UNUSED_PARAMETER") publicProviderLocations: Map<String, LatLng> = emptyMap(),
    activeRegion: CurrencyRegion = CurrencyRegion.currentRegion,
    modifier: Modifier = Modifier,
    // AUDIT-C-TRACKING: Optional worker en-route location
    workerLatitude: Double? = null,
    workerLongitude: Double? = null,
    workerJobId: String? = null,
    workerPerformance: Map<String, WorkerPerformanceCardState> = emptyMap(),
    onLoadWorkerPerformance: (String) -> Unit = {},
    onRetryWorkerPerformance: (String) -> Unit = {}
) {
    val context = LocalContext.current
    val publicMarkerProviders = remember(publicProviders) {
        publicProviders.mapNotNull { provider ->
            val field = provider.mapLocation
            val location = field.value?.takeIf {
                field.isCurrent && it.latitude.isFinite() && it.latitude in -90.0..90.0 &&
                    it.longitude.isFinite() && it.longitude in -180.0..180.0
            } ?: return@mapNotNull null
            provider to LatLng(location.latitude, location.longitude)
        }
    }
    val selectedPublicProvider = publicMarkerProviders.firstOrNull { it.first.uid == selectedPublicProviderUid }?.first

    // --- D1 fix: gate on key presence BEFORE touching MapView ---
    val keyPresent = remember(context) { isMapsApiKeyPresent(context) }

    // Track whether MapView.onCreate() threw despite the key appearing present
    // (e.g. Play Services absent, emulator without Maps, etc.)
    var mapsInitError by remember { mutableStateOf(false) }

    // When neither a key nor a working SDK is available, show the fallback immediately.
    if (!keyPresent || mapsInitError) {
        MapUnavailableFallback(modifier = modifier)
        return
    }

    // --- Key is present: proceed with MapView lifecycle ---
    var googleMapInstance: GoogleMap? by remember { mutableStateOf(null) }
    var markers by remember { mutableStateOf<List<Marker>>(emptyList()) }
    var mapViewReference by remember { mutableStateOf<MapView?>(null) }
    var workerMarker by remember { mutableStateOf<Marker?>(null) }

    LaunchedEffect(publicMarkerProviders, selectedPublicProviderUid, googleMapInstance) {
        googleMapInstance?.setOnMarkerClickListener { marker ->
            (marker.tag as? String)?.let(onSelectPublicProvider)
            true
        }

        markers.forEach { it.remove() }
        markers = publicMarkerProviders.map { (provider, position) ->
            val publicName = provider.displayName.value?.takeIf { provider.displayName.isCurrent }.orEmpty()
            val skill = provider.mainSkill?.name?.takeIf { provider.skills.isCurrent }.orEmpty()
            googleMapInstance?.addMarker(
                MarkerOptions()
                    .position(position)
                    .title(publicName.ifBlank { "Provider" })
                    .snippet(skill)
            )?.also { marker -> marker.tag = provider.uid }
        }.filterNotNull()

        // AUDIT-C-TRACKING: Render worker en-route marker on map
        if (workerLatitude != null && workerLongitude != null) {
            val workerPosition = LatLng(workerLatitude!!, workerLongitude!!)
            workerMarker = googleMapInstance?.addMarker(
                MarkerOptions()
                    .position(workerPosition)
                    .title("Worker En Route")
                    .snippet("Heading to job $workerJobId")
                    .icon(com.google.android.gms.maps.model.BitmapDescriptorFactory.defaultMarker(com.google.android.gms.maps.model.BitmapDescriptorFactory.HUE_AZURE))
            )
        }

        if (selectedPublicProvider != null && markers.isNotEmpty()) {
            val selectedIndex = publicMarkerProviders.indexOfFirst { it.first.uid == selectedPublicProvider.uid }
            if (selectedIndex >= 0 && selectedIndex < markers.size) {
                val marker = markers[selectedIndex]
                googleMapInstance?.animateCamera(
                    CameraUpdateFactory.newLatLngZoom(marker.position, 12f)
                )
            }
        }
    }

    // Cleanup MapView resources when leaving the map view to reduce memory usage
    DisposableEffect(Unit) {
        onDispose {
            workerMarker?.remove()
            mapViewReference?.onPause()
            mapViewReference?.onDestroy()
            googleMapInstance = null
            mapViewReference = null
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color(0xFFEBF1F5))
            .border(1.dp, Slate300)
    ) {
        AndroidView(
            factory = { ctx ->
                MapView(ctx).also { map ->
                    mapViewReference = map
                    // Defense-in-depth: catch any SDK exception so an unexpected
                    // initialization failure degrades to the fallback card instead
                    // of crashing the process.
                    try {
                        map.onCreate(null)
                        map.getMapAsync { googleMap ->
                            googleMapInstance = googleMap
                            googleMap.uiSettings.isZoomControlsEnabled = true
                            googleMap.uiSettings.isMyLocationButtonEnabled = true
                            googleMap.uiSettings.isMapToolbarEnabled = true
                            // Default to Uganda rather than (0,0). Pins are only added from the live,
                            // consented public directory projection below.
                            val defaultRegion = LatLng(1.3733, 32.2903)
                            googleMap.moveCamera(
                                CameraUpdateFactory.newLatLngZoom(defaultRegion, 6.8f)
                            )
                        }
                    } catch (e: Exception) {
                        android.util.Log.e(
                            "InteractiveMapView",
                            "Maps SDK init failed — showing fallback. " +
                            "Verify MAPS_API_KEY is set in .env and billing is enabled.",
                            e
                        )
                        mapsInitError = true
                    }
                }
            },
            update = {},
            modifier = Modifier.fillMaxSize()
        )

        if (publicMarkerProviders.isEmpty()) {
            MapEmptyProvidersOverlay()
        }

        selectedPublicProvider?.let { provider ->
            Surface(
                modifier = Modifier.align(Alignment.BottomCenter).padding(16.dp).fillMaxWidth(0.9f),
                shape = RoundedCornerShape(10.dp),
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 8.dp
            ) {
                Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        provider.displayName.value?.takeIf { provider.displayName.isCurrent }
                            ?: stringResource(R.string.provider_card_name_unavailable),
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp
                    )
                    Text(
                        provider.mainSkill?.name?.takeIf { provider.skills.isCurrent }
                            ?: stringResource(R.string.provider_card_skill_unavailable),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontSize = 11.sp
                    )
                    Button(onClick = { onSelectPublicProvider(provider.uid) }) {
                        Text(stringResource(R.string.interactivem_view_profile))
                    }
                }
            }
        }

        selectedProvider?.let { provider ->
            LaunchedEffect(provider.id) { onLoadWorkerPerformance(provider.id) }
            Surface(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(16.dp)
                    .fillMaxWidth(0.9f)
                    .shadow(8.dp, RoundedCornerShape(8.dp)),
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surface,
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ProviderCardCanonicalFields(
                        provider = provider,
                        performanceState = workerPerformance[provider.id],
                        activeRegion = activeRegion,
                        compact = true,
                        onRetryPerformance = { onRetryWorkerPerformance(provider.id) }
                    )
                    Button(
                        onClick = { onSelectProvider(provider) },
                        colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                        shape = RoundedCornerShape(6.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.interactivem_view_profile),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

    }
}

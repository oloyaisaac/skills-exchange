package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.ServiceProviderEntity
import com.example.data.remote.MapsGroundingResult
import com.example.ui.theme.*
import com.example.util.CurrencyRegion
import com.example.util.ExternalLinks
import androidx.compose.material3.MaterialTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchModal(
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    searchResults: List<ServiceProviderEntity>,
    onSelectProvider: (ServiceProviderEntity) -> Unit,
    onSearchGoogleMaps: (String) -> Unit,
    mapsResults: MapsGroundingResult?,
    isMapsSearching: Boolean,
    onDismiss: () -> Unit
) {
    // AUDIT-R34: the "Open in Google Maps" label was rendered with no click handler at all, so it
    // looked like a button and did nothing. Opening it needs a scheme check first: the URI is model
    // grounding output, not a constant.
    val uriHandler = LocalUriHandler.current
    var selectedTab by remember { mutableStateOf(0) } // 0 = Skill Providers, 1 = Google Maps Grounding

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        scrimColor = Slate900.copy(alpha = 0.6f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.search_search_maps_ai_grounding),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 1.sp,
                    color = SignalBlue
                )
                IconButton(onClick = onDismiss) {
                    Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = Slate500)
                }
            }

            // Mode Selector Tabs
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp)
                    .background(Slate100, RoundedCornerShape(8.dp))
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Surface(
                    onClick = { selectedTab = 0 },
                    shape = RoundedCornerShape(6.dp),
                    color = if (selectedTab == 0) Color.White else Color.Transparent,
                    shadowElevation = if (selectedTab == 0) 2.dp else 0.dp,
                    modifier = Modifier.weight(1f)
                ) {
                    Box(modifier = Modifier.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                        Text(
                            text = stringResource(R.string.search_skill_providers),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selectedTab == 0) SignalBlue else Slate600
                        )
                    }
                }

                Surface(
                    onClick = {
                        selectedTab = 1
                        if (mapsResults == null && searchQuery.isNotBlank()) {
                            onSearchGoogleMaps(searchQuery)
                        } else if (mapsResults == null) {
                            onSearchGoogleMaps("Hardware stores and plumbing material suppliers")
                        }
                    },
                    shape = RoundedCornerShape(6.dp),
                    color = if (selectedTab == 1) Color.White else Color.Transparent,
                    shadowElevation = if (selectedTab == 1) 2.dp else 0.dp,
                    modifier = Modifier.weight(1f)
                ) {
                    Box(modifier = Modifier.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(text = stringResource(R.string.search_google_maps_ai), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (selectedTab == 1) SignalBlue else Slate600)
                        }
                    }
                }
            }

            OutlinedTextField(
                value = searchQuery,
                onValueChange = {
                    onSearchQueryChange(it)
                    if (selectedTab == 1 && it.length > 3) {
                        onSearchGoogleMaps(it)
                    }
                },
                placeholder = {
                    Text(
                        text = if (selectedTab == 0) "Search by skill or name (e.g. Electrician, Plumbing)..." else "Search Google Maps (e.g. 240V Breaker supplier, Copper pipes)...",
                        fontSize = 12.sp,
                        // R12-P2-06: placeholder copy is text; Slate400 is a graphics tint.
                        color = Slate500
                    )
                },
                leadingIcon = { Icon(imageVector = Icons.Default.Search, contentDescription = "Search", tint = Slate500) },
                trailingIcon = {
                    if (selectedTab == 1) {
                        IconButton(onClick = { onSearchGoogleMaps(searchQuery.ifBlank { "Hardware & Plumbing suppliers" }) }) {
                            Icon(imageVector = Icons.Default.Map, contentDescription = "Ground", tint = SignalBlue)
                        }
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                shape = RoundedCornerShape(6.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SignalBlue,
                    unfocusedBorderColor = Slate300
                ),
                singleLine = true
            )

            if (selectedTab == 0) {
                if (searchResults.isEmpty()) {
                    Text(
                        text = stringResource(R.string.search_no_verified_service_providers_match_your),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Normal,
                        color = Slate500,
                        modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)
                    )
                } else {
                    Text(
                        text = stringResource(R.string.search_searchresults_size_matching_verified_service_pro),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate500,
                        modifier = Modifier.padding(top = 12.dp, bottom = 6.dp)
                    )
                }
                LazyColumn(
                    modifier = Modifier.fillMaxHeight(0.5f),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(searchResults, key = { it.id }) { provider ->
                        Surface(
                            onClick = {
                                onSelectProvider(provider)
                                onDismiss()
                            },
                            shape = RoundedCornerShape(6.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(text = provider.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                    Text(text = stringResource(R.string.search_provider_tagline_provider_neighborhood), fontSize = 11.sp, color = Slate600)
                                }
                                // R04: `toInt()` truncated (1,299.9 -> "1,299") and dropped the
                                // currency symbol every other provider surface shows. Same formatter
                                // as ProviderCard/ProviderDetailSheet, so one rate reads one way.
                                Text(text = stringResource(R.string.search_currencyregion_format_provider_hourlyrate_hr), fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, color = IndustrialEmeraldDark)
                            }
                        }
                    }
                }
            } else {
                // Google Maps AI Grounding Tab
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp, bottom = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.search_real_places_near_you_google_maps),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = SignalBlue
                    )
                    if (isMapsSearching) {
                        CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = SignalBlue)
                    }
                }

                if (mapsResults != null) {
                    val currentResult = mapsResults

                    if (currentResult.error != null) {
                        // R05-P2-05: a failure is stated plainly; no placeholder shops are shown.
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = Color(0xFFFFF4E5),
                            border = androidx.compose.foundation.BorderStroke(1.dp, AmberUrgent),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 8.dp)
                        ) {
                            Text(
                                text = currentResult.error,
                                fontSize = 11.sp,
                                color = Slate800,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }
if (currentResult.summary.isEmpty() && !currentResult.isGrounded) {
                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = Color(0xFFF5F5F5),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
                                modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                            ) {
                                Text(
                                    text = stringResource(R.string.search_no_places_found_on_google_maps),
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Normal,
                                    color = Slate600,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }

                        if (currentResult != null && currentResult.isGrounded) {

                    if (currentResult.summary.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = if (currentResult.isGrounded) Color(0xFFE8F0FE) else Color(0xFFF5F5F5),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (currentResult.isGrounded) SignalBlue else Slate200
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 8.dp)
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text(
                                    text = if (currentResult.isGrounded) {
                                        "✅ Verified on Google Maps"
                                    } else {
                                        "⚠️ Not verified on Google Maps"
                                    },
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (currentResult.isGrounded) SignalBlue else Slate600
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = currentResult.summary.take(280) + if (currentResult.summary.length > 280) "..." else "",
                                    fontSize = 11.sp,
                                    color = Slate800
                                )
                            }
                        }
                    }

                    if (currentResult.isGrounded) {
                        LazyColumn(
                            modifier = Modifier.fillMaxHeight(0.5f),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(currentResult.places) { place ->
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    border = androidx.compose.foundation.BorderStroke(1.dp, Slate200),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(text = place.name, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Slate900)
                                            Text(text = stringResource(R.string.search_google_maps), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = SignalBlue)
                                        }
                                        if (place.address.isNotEmpty()) {
                                            Spacer(modifier = Modifier.height(2.dp))
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                Icon(imageVector = Icons.Default.LocationOn, contentDescription = null, tint = SignalBlue, modifier = Modifier.size(12.dp))
                                                Text(text = place.address, fontSize = 11.sp, color = Slate600)
                                            }
                                        }
                                        val openable = ExternalLinks.openableMapUri(place.mapsUrl)
                                        if (openable != null) {
                                            Spacer(modifier = Modifier.height(6.dp))
                                            Text(
                                                text = stringResource(R.string.search_open_in_google_maps),
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = SignalBlue,
                                                modifier = Modifier.clickable {
                                                    // A link that fails to resolve must not take the
                                                    // search screen down with it.
                                                    runCatching { uriHandler.openUri(openable) }
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(140.dp)
                            .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Button(
                            onClick = { onSearchGoogleMaps(searchQuery.ifBlank { "Hardware & Plumbing suppliers in Kampala" }) },
                            colors = ButtonDefaults.buttonColors(containerColor = SignalBlue),
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(stringResource(R.string.search_find_nearby_material_suppliers_on_google), fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
}

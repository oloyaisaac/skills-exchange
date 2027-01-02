package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Work
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Divider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.example.R
import com.example.data.remote.PublicField
import com.example.data.remote.PublicProviderDirectoryEntry
import com.example.data.remote.PublicProviderDirectoryState
import com.example.data.remote.PublicProviderProfileDetails
import com.example.data.remote.PublicProviderProfileState
import com.example.ui.theme.SignalBlue
import com.example.util.CurrencyRegion
import java.text.DateFormat
import java.text.NumberFormat
import java.util.Date
import java.util.Locale

@Composable
fun PublicProviderDirectoryScreen(
    state: PublicProviderDirectoryState,
    selectedCategory: String?,
    isAuthenticated: Boolean,
    canEditOwnProfile: Boolean,
    onSignIn: () -> Unit,
    onRefresh: () -> Unit,
    onLoadMore: () -> Unit,
    onOpenProfile: (PublicProviderDirectoryEntry) -> Unit,
    onEditOwnProfile: () -> Unit,
    onOpenInbox: () -> Unit,
    modifier: Modifier = Modifier
) {
    var search by rememberSaveable { mutableStateOf("") }
    Column(modifier.fillMaxSize().padding(horizontal = 10.dp, vertical = 6.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.public_provider_directory_title), fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Text(stringResource(R.string.public_provider_directory_subtitle), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (isAuthenticated) {
                    TextButton(onClick = onOpenInbox) {
                        Text(stringResource(R.string.public_provider_inbox), fontSize = 11.sp)
                    }
                }
                if (canEditOwnProfile) {
                    TextButton(onClick = onEditOwnProfile) {
                        Text(stringResource(R.string.public_provider_edit_profile), fontSize = 11.sp)
                    }
                }
            }
        }
        OutlinedTextField(
            value = search,
            onValueChange = { search = it },
            label = { Text(stringResource(R.string.public_provider_search_hint)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
        )
        if (state is PublicProviderDirectoryState.Loaded) {
            state.lastCheckedServerNowMillis?.let { checkedAt ->
                Row(
                    Modifier.fillMaxWidth().padding(bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (state.isRefreshing) CircularProgressIndicator(Modifier.size(12.dp), strokeWidth = 2.dp)
                    Text(
                        stringResource(R.string.public_provider_last_checked, formatPublicProviderServerTime(checkedAt)),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontSize = 10.sp
                    )
                }
            }
        }
        when (state) {
            PublicProviderDirectoryState.NotLoaded,
            PublicProviderDirectoryState.Loading -> DirectoryLoading()
            PublicProviderDirectoryState.SignInRequired -> DirectoryMessage(
                message = stringResource(R.string.public_provider_sign_in_required),
                actionLabel = stringResource(R.string.public_provider_sign_in),
                onAction = onSignIn
            )
            is PublicProviderDirectoryState.Unavailable -> DirectoryMessage(
                message = state.message,
                actionLabel = stringResource(R.string.public_provider_retry),
                onAction = onRefresh
            )
            is PublicProviderDirectoryState.Loaded -> {
                val visible = remember(state.entries, search, selectedCategory) {
                    val q = search.trim()
                    state.entries.filter { entry ->
                        val matchesCategory = selectedCategory.isNullOrBlank() ||
                            entry.category.value?.equals(selectedCategory, ignoreCase = true) == true
                        val matchesQuery = q.length < 2 || listOfNotNull(
                            entry.name,
                            entry.category.value,
                            entry.tagline.value,
                            entry.bio.value,
                            entry.serviceArea.value?.joinToString(" "),
                            entry.skills.value?.joinToString(" ") { it.name }
                        ).any { it.contains(q, ignoreCase = true) }
                        matchesCategory && matchesQuery
                    }
                }
                if (search.trim().length >= 2 && state.nextCursor != null) {
                    Text(
                        stringResource(R.string.public_provider_search_loaded_page_only),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontSize = 10.sp,
                        modifier = Modifier.padding(bottom = 5.dp)
                    )
                }
                if (state.errorMessage != null) {
                    Text(state.errorMessage, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
                }
                if (visible.isEmpty()) {
                    DirectoryMessage(
                        message = if (state.entries.isEmpty()) stringResource(R.string.public_provider_directory_empty)
                        else stringResource(R.string.public_provider_search_no_matches),
                        actionLabel = if (state.nextCursor != null) stringResource(R.string.public_provider_load_more)
                        else stringResource(R.string.public_provider_refresh),
                        onAction = if (state.nextCursor != null) onLoadMore else onRefresh
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(bottom = 22.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(visible, key = { it.uid }) { entry ->
                            PublicProviderCard(provider = entry, onClick = { onOpenProfile(entry) })
                        }
                        if (state.nextCursor != null) {
                            item(key = "public-directory-next-page") {
                                OutlinedButton(
                                    onClick = onLoadMore,
                                    enabled = !state.isLoadingMore,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    if (state.isLoadingMore) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                                    else Text(stringResource(R.string.public_provider_load_more))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DirectoryLoading() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

@Composable
private fun DirectoryMessage(message: String, actionLabel: String, onAction: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxWidth().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(message, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
        Button(onClick = onAction) { Text(actionLabel) }
    }
}

@Composable
fun PublicProviderCard(
    provider: PublicProviderDirectoryEntry,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PublicProviderFacts(provider, compact = true)
            Divider(color = MaterialTheme.colorScheme.outlineVariant)
            Text(
                stringResource(R.string.public_provider_view_profile),
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.SemiBold,
                fontSize = 11.sp
            )
        }
    }
}

@Composable
private fun PublicProviderFacts(provider: PublicProviderDirectoryEntry, compact: Boolean) {
    val name = provider.displayName.value?.takeIf { provider.displayName.isCurrent }
        ?: stringResource(R.string.provider_card_name_unavailable)
    val size = if (compact) 48.dp else 68.dp
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Top) {
        PublicProviderAvatar(name, provider.photoUrl, size)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(name, fontWeight = FontWeight.Bold, fontSize = if (compact) 14.sp else 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (provider.identityVerified.value == true && provider.identityVerified.freshness == PublicField.Freshness.CURRENT) {
                    Icon(
                        Icons.Default.CheckCircle,
                        contentDescription = stringResource(R.string.public_provider_identity_verified),
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(17.dp)
                    )
                }
            }
            Text(
                text = if (provider.identityVerified.value == true && provider.identityVerified.freshness == PublicField.Freshness.CURRENT)
                    stringResource(R.string.public_provider_identity_verified)
                else stringResource(R.string.public_provider_identity_unconfirmed),
                fontSize = 10.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                provider.mainSkill?.name?.takeIf { provider.skills.isCurrent }
                    ?: stringResource(R.string.provider_card_skill_unavailable),
                fontWeight = FontWeight.SemiBold,
                fontSize = if (compact) 12.sp else 14.sp
            )
            if (!provider.tagline.value.isNullOrBlank() && provider.tagline.isCurrent) {
                Text(provider.tagline.value.orEmpty(), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        FactCell(
            icon = { Icon(Icons.Default.LocationOn, null, Modifier.size(14.dp)) },
            label = provider.distanceKm.value?.takeIf { provider.distanceKm.isCurrent && it.isFinite() }
                ?.let { stringResource(R.string.public_provider_distance_km, formatOneDecimal(it)) }
                ?: stringResource(R.string.provider_card_distance_unavailable),
            modifier = Modifier.weight(1f)
        )
        FactCell(
            icon = { Icon(Icons.Default.Star, null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.tertiary) },
            label = publicRatingLabel(provider),
            modifier = Modifier.weight(1.2f)
        )
        FactCell(
            icon = { Icon(Icons.Default.Work, null, Modifier.size(14.dp)) },
            label = provider.completedJobs.value?.takeIf { provider.completedJobs.isCurrent }?.let {
                stringResource(R.string.public_provider_completed_jobs, it)
            } ?: stringResource(R.string.public_provider_count_unavailable),
            modifier = Modifier.weight(1f)
        )
    }
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        FactCell(
            icon = { Icon(Icons.Default.Schedule, null, Modifier.size(14.dp)) },
            label = when {
                provider.availableNow.value == true && provider.availableNow.freshness == PublicField.Freshness.CURRENT -> stringResource(R.string.public_provider_available_now)
                provider.availableNow.value == false && provider.availableNow.freshness == PublicField.Freshness.CURRENT -> stringResource(R.string.public_provider_not_available_now)
                else -> stringResource(R.string.public_provider_availability_unconfirmed)
            },
            modifier = Modifier.weight(1.2f)
        )
        val price = provider.publishedStartingPrice.value?.takeIf { provider.publishedStartingPrice.isCurrent && it.priceMinor > 0 }
        FactCell(
            icon = { Text(stringResource(R.string.currency_ugx_code), fontSize = 10.sp, fontWeight = FontWeight.Bold) },
            label = price?.let {
                stringResource(R.string.public_provider_starting_price, CurrencyRegion.formatMinor(it.priceMinor, CurrencyRegion.UGANDA), unitLabel(it.unit))
            } ?: stringResource(R.string.public_provider_price_on_request),
            modifier = Modifier.weight(1.8f)
        )
    }
}

@Composable
private fun PublicProviderAvatar(name: String, photo: PublicField<String>, size: androidx.compose.ui.unit.Dp) {
    val photoUrl = photo.value?.takeIf { photo.isCurrent && it.startsWith("https://") }
    if (photoUrl != null) {
        AsyncImage(
            model = photoUrl,
            contentDescription = stringResource(R.string.public_provider_photo_description, name),
            modifier = Modifier.size(size).clip(CircleShape)
        )
    } else {
        val initials = name.trim().split(Regex("\\s+")).filter(String::isNotBlank)
            .let { words -> (words.firstOrNull()?.firstOrNull()?.toString().orEmpty() + words.lastOrNull()?.takeIf { words.size > 1 }?.firstOrNull()?.toString().orEmpty()).uppercase(Locale.ROOT) }
        Box(
            Modifier.size(size).clip(CircleShape).background(MaterialTheme.colorScheme.secondaryContainer),
            contentAlignment = Alignment.Center
        ) {
            if (initials.isBlank()) Icon(Icons.Default.Person, null, tint = MaterialTheme.colorScheme.onSecondaryContainer)
            else Text(initials, color = MaterialTheme.colorScheme.onSecondaryContainer, fontWeight = FontWeight.Bold, fontSize = if (size < 55.dp) 14.sp else 18.sp)
        }
    }
}

@Composable
private fun FactCell(icon: @Composable () -> Unit, label: String, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        icon()
        Text(label, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun publicRatingLabel(provider: PublicProviderDirectoryEntry): String {
    val count = provider.reviewCount.value?.takeIf { provider.reviewCount.isCurrent }
    if (count == null) return stringResource(R.string.public_provider_rating_unavailable)
    if (count == 0) return stringResource(R.string.reviews_none_yet)
    if (count < 5) return stringResource(R.string.public_provider_rating_new, count)
    val average = provider.ratingAverage.value?.takeIf {
        provider.ratingAverage.isCurrent && it.isFinite() && it in 1.0..5.0
    } ?: return stringResource(R.string.public_provider_rating_unavailable)
    return stringResource(R.string.public_provider_rating_average, String.format(Locale.US, "%.1f", average), count)
}

private fun formatOneDecimal(value: Double): String = String.format(Locale.US, "%.1f", value)

internal fun formatPublicProviderServerTime(epochMillis: Long): String =
    DateFormat.getTimeInstance(DateFormat.SHORT, Locale.getDefault()).format(Date(epochMillis))

private fun unitLabel(unit: String): String = when (unit) {
    "HOUR" -> "per hour"
    "JOB" -> "per job"
    "VISIT" -> "per visit"
    "SESSION" -> "per session"
    "DAY" -> "per day"
    "ITEM" -> "per item"
    else -> unit.lowercase(Locale.ROOT)
}

@Composable
fun PublicProviderProfileDialog(
    state: PublicProviderProfileState,
    canMessage: Boolean,
    isOwnProfile: Boolean,
    reviewReportMessage: String?,
    reviewReportIsError: Boolean,
    reviewReportIsSubmitting: Boolean,
    reviewResponseMessage: String?,
    reviewResponseIsError: Boolean,
    reviewResponseIsSubmitting: Boolean,
    onDismiss: () -> Unit,
    onRetry: () -> Unit,
    onReportReview: (reviewId: String, reason: String) -> Unit,
    onDismissReviewReport: () -> Unit,
    onRespondToReview: (reviewId: String, response: String) -> Unit,
    onDismissReviewResponse: () -> Unit,
    onRequestService: (PublicProviderDirectoryEntry) -> Unit,
    onMessage: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.ArrowBack, contentDescription = stringResource(R.string.public_provider_back))
                    }
                    Text(stringResource(R.string.public_provider_profile_title), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Spacer(Modifier.weight(1f))
                    if (state is PublicProviderProfileState.Unavailable) {
                        IconButton(onClick = onRetry) { Icon(Icons.Default.Refresh, contentDescription = stringResource(R.string.public_provider_retry)) }
                    }
                }
                Divider(color = MaterialTheme.colorScheme.outlineVariant)
                when (state) {
                    PublicProviderProfileState.NotLoaded,
                    PublicProviderProfileState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    is PublicProviderProfileState.Unavailable -> DirectoryMessage(
                        message = state.message,
                        actionLabel = stringResource(R.string.public_provider_retry),
                        onAction = onRetry
                    )
                    is PublicProviderProfileState.Refreshing -> PublicProviderProfileBody(
                        details = state.profile,
                        canMessage = canMessage,
                        isOwnProfile = isOwnProfile,
                        isRefreshing = true,
                        reviewReportMessage = reviewReportMessage,
                        reviewReportIsError = reviewReportIsError,
                        reviewReportIsSubmitting = reviewReportIsSubmitting,
                        reviewResponseMessage = reviewResponseMessage,
                        reviewResponseIsError = reviewResponseIsError,
                        reviewResponseIsSubmitting = reviewResponseIsSubmitting,
                        onReportReview = onReportReview,
                        onDismissReviewReport = onDismissReviewReport,
                        onRespondToReview = onRespondToReview,
                        onDismissReviewResponse = onDismissReviewResponse,
                        onRequestService = onRequestService,
                        onMessage = onMessage
                    )
                    is PublicProviderProfileState.Loaded -> PublicProviderProfileBody(
                        details = state.profile,
                        canMessage = canMessage,
                        isOwnProfile = isOwnProfile,
                        isRefreshing = false,
                        reviewReportMessage = reviewReportMessage,
                        reviewReportIsError = reviewReportIsError,
                        reviewReportIsSubmitting = reviewReportIsSubmitting,
                        reviewResponseMessage = reviewResponseMessage,
                        reviewResponseIsError = reviewResponseIsError,
                        reviewResponseIsSubmitting = reviewResponseIsSubmitting,
                        onReportReview = onReportReview,
                        onDismissReviewReport = onDismissReviewReport,
                        onRespondToReview = onRespondToReview,
                        onDismissReviewResponse = onDismissReviewResponse,
                        onRequestService = onRequestService,
                        onMessage = onMessage
                    )
                }
            }
        }
    }
}

@Composable
private fun PublicProviderProfileBody(
    details: PublicProviderProfileDetails,
    canMessage: Boolean,
    isOwnProfile: Boolean,
    isRefreshing: Boolean,
    reviewReportMessage: String?,
    reviewReportIsError: Boolean,
    reviewReportIsSubmitting: Boolean,
    reviewResponseMessage: String?,
    reviewResponseIsError: Boolean,
    reviewResponseIsSubmitting: Boolean,
    onReportReview: (reviewId: String, reason: String) -> Unit,
    onDismissReviewReport: () -> Unit,
    onRespondToReview: (reviewId: String, response: String) -> Unit,
    onDismissReviewResponse: () -> Unit,
    onRequestService: (PublicProviderDirectoryEntry) -> Unit,
    onMessage: () -> Unit
) {
    val provider = details.provider
    var selectedReviewId by remember(provider.uid) { mutableStateOf<String?>(null) }
    var respondingReviewId by remember(provider.uid) { mutableStateOf<String?>(null) }
    ReviewReportDialog(
        reviewId = selectedReviewId,
        isSubmitting = reviewReportIsSubmitting,
        resultMessage = reviewReportMessage,
        resultIsError = reviewReportIsError,
        onSubmit = { reason -> selectedReviewId?.let { onReportReview(it, reason) } },
        onDismiss = { if (!reviewReportIsSubmitting) selectedReviewId = null },
        onDismissResult = onDismissReviewReport
    )
    // GAP-013: only reachable on the caller's own profile, and only for a review with no response
    // yet -- the server enforces the same one-response rule, so this is UX, not the guard.
    ReviewResponseDialog(
        reviewId = respondingReviewId,
        isSubmitting = reviewResponseIsSubmitting,
        resultMessage = reviewResponseMessage,
        resultIsError = reviewResponseIsError,
        onSubmit = { response -> respondingReviewId?.let { onRespondToReview(it, response) } },
        onDismiss = { if (!reviewResponseIsSubmitting) respondingReviewId = null },
        onDismissResult = onDismissReviewResponse
    )
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            stringResource(R.string.public_provider_profile_checked, formatPublicProviderServerTime(details.serverNowMillis)),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            fontSize = 10.sp
        )
        if (isRefreshing) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                CircularProgressIndicator(Modifier.size(12.dp), strokeWidth = 2.dp)
                Text(stringResource(R.string.public_provider_profile_refreshing), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                PublicProviderFacts(provider, compact = false)
                val bio = provider.bio.value?.takeIf { provider.bio.isCurrent && it.isNotBlank() }
                if (bio != null) Text(bio, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                val areas = provider.serviceArea.value?.takeIf { provider.serviceArea.isCurrent }.orEmpty()
                Text(
                    text = if (areas.isEmpty()) stringResource(R.string.public_provider_service_area_unavailable)
                    else stringResource(R.string.public_provider_service_area, areas.joinToString(" · ")),
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        PublicRatingBreakdownSection(details)

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.public_provider_services_title), fontWeight = FontWeight.Bold, fontSize = 16.sp)
            val skills = provider.skills.value?.takeIf { provider.skills.isCurrent }.orEmpty()
            if (skills.isEmpty()) {
                Text(stringResource(R.string.public_provider_services_unavailable), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            } else {
                skills.forEach { skill -> PublicProviderServiceRow(skill.name, skill.skillFamily, skill.verification, skill.licensedTrade, skill.publishedPriceMinor, skill.publishedPriceUnit) }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.reviews_section_title), fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Text(stringResource(R.string.public_provider_review_count, provider.reviewCount.value ?: 0), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 11.sp)
            }
            if (details.reviews.isEmpty()) {
                Text(stringResource(R.string.reviews_none_yet), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            } else {
                details.reviews.forEach { review ->
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(stringResource(R.string.public_provider_review_stars, review.stars), color = MaterialTheme.colorScheme.tertiary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            Text(review.text, fontSize = 13.sp)
                            Text(stringResource(R.string.public_provider_anonymous_review), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp)
                            // GAP-013: the provider's single response, when the server projected one.
                            review.providerResponse?.takeIf { it.isNotBlank() }?.let { providerResponse ->
                                Text(stringResource(R.string.review_response_yours), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                                Text(providerResponse, fontSize = 12.sp)
                            }
                            if (isOwnProfile && review.providerResponse.isNullOrBlank()) {
                                TextButton(
                                    onClick = {
                                        if (!reviewResponseIsSubmitting) {
                                            onDismissReviewResponse()
                                            respondingReviewId = review.publicReviewId
                                        }
                                    },
                                    enabled = !reviewResponseIsSubmitting,
                                    contentPadding = PaddingValues(horizontal = 0.dp, vertical = 0.dp)
                                ) {
                                    Text(stringResource(R.string.review_response_action), fontSize = 10.sp)
                                }
                            }
                            TextButton(
                                onClick = {
                                    if (!reviewReportIsSubmitting) {
                                        onDismissReviewReport()
                                        selectedReviewId = review.publicReviewId
                                    }
                                },
                                enabled = !reviewReportIsSubmitting,
                                contentPadding = PaddingValues(horizontal = 0.dp, vertical = 0.dp)
                            ) {
                                Text(stringResource(R.string.review_report_action), fontSize = 10.sp)
                            }
                        }
                    }
                }
            }
            if (details.reviews.size >= details.reviewsLimitedTo) {
                Text(stringResource(R.string.public_provider_reviews_limited, details.reviewsLimitedTo), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        if (!isOwnProfile) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Button(
                    onClick = { onRequestService(provider) },
                    enabled = provider.mainSkill != null && !isRefreshing,
                    modifier = Modifier.fillMaxWidth()
                ) { Text(stringResource(R.string.public_provider_request_service)) }
                Text(stringResource(R.string.public_provider_request_targeted_disclosure), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = onMessage, enabled = canMessage && !isRefreshing, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.public_provider_message))
                }
                if (!canMessage) Text(stringResource(R.string.public_provider_message_authorization_required), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Spacer(Modifier.height(14.dp))
    }
}

@Composable
private fun PublicRatingBreakdownSection(details: PublicProviderProfileDetails) {
    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Text(stringResource(R.string.public_provider_rating_breakdown), fontWeight = FontWeight.Bold, fontSize = 16.sp)
        val total = details.ratingBreakdown.total.value
        Text(
            text = when (details.ratingBreakdown.scope) {
                "ALL_VISIBLE_RATINGS" -> stringResource(R.string.public_provider_breakdown_all, total ?: 0)
                "LATEST_500_VISIBLE_SAMPLE" -> stringResource(R.string.public_provider_breakdown_sample, total ?: 0)
                else -> stringResource(R.string.public_provider_breakdown_unavailable)
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            fontSize = 11.sp
        )
        (5 downTo 1).forEach { stars ->
            val count = details.ratingBreakdown.stars[stars]?.value
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.public_provider_stars_label, stars), fontSize = 11.sp, modifier = Modifier.width(50.dp))
                Text(count?.let { NumberFormat.getIntegerInstance(Locale.US).format(it) } ?: "—", fontSize = 11.sp, modifier = Modifier.width(32.dp))
                if (count == null) Text(stringResource(R.string.public_provider_count_unavailable), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun PublicProviderServiceRow(
    name: String,
    skillFamily: String,
    verification: PublicField<Boolean>,
    licensedTrade: PublicField<Boolean>,
    priceMinor: PublicField<Long>,
    priceUnit: PublicField<String>
) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            Text(stringResource(R.string.public_provider_skill_family, skillFamily), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                if (verification.value == true && verification.freshness == PublicField.Freshness.CURRENT)
                    stringResource(R.string.public_provider_skill_verified)
                else stringResource(R.string.public_provider_skill_not_verified),
                fontSize = 11.sp,
                color = if (verification.value == true) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (licensedTrade.value == true && licensedTrade.freshness == PublicField.Freshness.CURRENT) {
                Text(stringResource(R.string.public_provider_trade_licence_approved), fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
            }
            val price = priceMinor.value?.takeIf { priceMinor.isCurrent && it > 0 }
            val unit = priceUnit.value?.takeIf { priceUnit.isCurrent }
            Text(
                if (price != null && unit != null)
                    stringResource(R.string.public_provider_service_price, CurrencyRegion.formatMinor(price, CurrencyRegion.UGANDA), unitLabel(unit))
                else stringResource(R.string.public_provider_service_price_not_published),
                fontSize = 11.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

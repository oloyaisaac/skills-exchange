package com.example.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.db.ServiceProviderEntity
import com.example.data.remote.WorkerPerformanceCardState
import com.example.ui.theme.IndustrialEmerald
import com.example.ui.theme.IndustrialEmeraldDark
import com.example.util.CurrencyRegion
import java.util.Locale

/**
 * Shared rendering of the canonical provider facts. Listing, search and map result surfaces all use this
 * component so a stale entity field cannot quietly become a "real" rating, distance, verification badge
 * or availability claim on just one of them.
 *
 * These optional values must come from a trusted, current source. Until a surface has such a source it
 * passes null and this component renders an explicit unknown state instead of substituting catalogue
 * fields. Profile photos are not public on the current provider entity, so the real-name initials are the
 * intentional placeholder (never a stock image).
 */
@Composable
fun ProviderCardCanonicalFields(
    provider: ServiceProviderEntity,
    performanceState: WorkerPerformanceCardState?,
    activeRegion: CurrencyRegion = CurrencyRegion.currentRegion,
    identityVerified: Boolean? = null,
    distanceMiles: Double? = null,
    availableNow: Boolean? = null,
    /** Must be a current published offer; local catalogue rate fields are never passed through. */
    publishedStartingPriceMinor: Long? = null,
    compact: Boolean = false,
    onRetryPerformance: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val presentation = remember(
        provider,
        performanceState,
        distanceMiles,
        identityVerified,
        availableNow,
        publishedStartingPriceMinor
    ) {
        ProviderCardPresenter.present(
            provider = provider,
            performanceState = performanceState,
            distanceMiles = distanceMiles,
            identityVerified = identityVerified,
            availableNow = availableNow,
            publishedStartingPriceMinor = publishedStartingPriceMinor
        )
    }
    val displayName = presentation.displayName.ifBlank {
        stringResource(R.string.provider_card_name_unavailable)
    }
    val avatarSize = if (compact) 42.dp else 52.dp
    val headlineSize = if (compact) 14.sp else 16.sp
    val detailSize = if (compact) 11.sp else 12.sp
    val verificationLabel = when (presentation.identityVerified) {
        true -> stringResource(R.string.provider_card_verification_confirmed)
        false -> stringResource(R.string.provider_card_verification_not_confirmed)
        null -> stringResource(R.string.provider_card_verification_unconfirmed)
    }
    val skillLabel = presentation.mainSkill?.let {
        stringResource(R.string.provider_card_main_skill, it)
    } ?: stringResource(R.string.provider_card_skill_unavailable)
    val distanceLabel = presentation.distanceMiles?.let {
        stringResource(R.string.provider_card_distance_miles, String.format(Locale.US, "%.1f", it))
    } ?: stringResource(R.string.provider_card_distance_unavailable)
    val availabilityLabel = when (presentation.availableNow) {
        true -> stringResource(R.string.provider_card_availability_available)
        false -> stringResource(R.string.provider_card_availability_unavailable)
        null -> stringResource(R.string.provider_card_availability_unconfirmed)
    }
    val ratingLabel = when (presentation.rating.state) {
        ProviderCardPresentation.Rating.State.LOADING -> stringResource(R.string.provider_card_rating_loading)
        ProviderCardPresentation.Rating.State.UNAVAILABLE -> stringResource(R.string.provider_card_rating_unavailable)
        ProviderCardPresentation.Rating.State.NEW -> {
            val count = presentation.rating.reviewCount ?: 0
            when (count) {
                0 -> stringResource(R.string.provider_card_rating_new_no_reviews)
                1 -> stringResource(R.string.provider_card_rating_new_one)
                else -> stringResource(R.string.provider_card_rating_new_count, count)
            }
        }
        ProviderCardPresentation.Rating.State.RATED -> {
            val average = String.format(Locale.US, "%.1f", presentation.rating.average ?: 0.0)
            val count = presentation.rating.reviewCount ?: 0
            if (count == 1) stringResource(R.string.provider_card_rating_one, average)
            else stringResource(R.string.provider_card_rating_count, average, count)
        }
    }
    val completedJobsLabel = when (presentation.completedJobs.state) {
        ProviderCardPresentation.CompletedJobs.State.LOADING ->
            stringResource(R.string.provider_card_jobs_loading)
        ProviderCardPresentation.CompletedJobs.State.UNAVAILABLE ->
            stringResource(R.string.provider_card_jobs_unavailable)
        ProviderCardPresentation.CompletedJobs.State.EXACT ->
            stringResource(R.string.provider_card_jobs_exact, presentation.completedJobs.count ?: 0)
        ProviderCardPresentation.CompletedJobs.State.BOUNDED_SAMPLE ->
            stringResource(R.string.provider_card_jobs_bounded, presentation.completedJobs.count ?: 0)
    }
    val startingPriceLabel = presentation.startingPriceMinor?.let {
        stringResource(
            R.string.provider_card_starting_price,
            CurrencyRegion.formatMinor(it, activeRegion)
        )
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(if (compact) 5.dp else 7.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                modifier = Modifier.size(avatarSize),
                shape = CircleShape,
                color = MaterialTheme.colorScheme.secondaryContainer,
                contentColor = MaterialTheme.colorScheme.onSecondaryContainer
            ) {
                Box(contentAlignment = Alignment.Center) {
                    val initials = presentation.avatarInitials
                    if (initials == null) {
                        androidx.compose.material3.Icon(
                            imageVector = Icons.Default.Person,
                            contentDescription = stringResource(R.string.provider_card_photo_unavailable),
                            modifier = Modifier.size(if (compact) 22.dp else 26.dp)
                        )
                    } else {
                        Text(
                            text = initials,
                            fontWeight = FontWeight.Bold,
                            fontSize = if (compact) 13.sp else 15.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = displayName,
                    fontSize = headlineSize,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    if (presentation.identityVerified == true) {
                        androidx.compose.material3.Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = IndustrialEmerald,
                            modifier = Modifier.size(13.dp)
                        )
                    }
                    Text(
                        text = verificationLabel,
                        fontSize = 10.sp,
                        fontWeight = if (presentation.identityVerified == true) FontWeight.Bold else FontWeight.Medium,
                        color = if (presentation.identityVerified == true) IndustrialEmeraldDark
                            else MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        Text(
            text = skillLabel,
            fontSize = detailSize,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            ProviderCardFact(
                text = ratingLabel,
                modifier = Modifier.weight(1f),
                fontSize = detailSize
            )
            ProviderCardFact(
                text = completedJobsLabel,
                modifier = Modifier.weight(1f),
                fontSize = detailSize
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            ProviderCardFact(
                text = distanceLabel,
                modifier = Modifier.weight(1f),
                fontSize = detailSize
            )
            ProviderCardFact(
                text = availabilityLabel,
                modifier = Modifier.weight(1f),
                fontSize = detailSize
            )
        }

        startingPriceLabel?.let { label ->
            Text(
                text = label,
                fontSize = detailSize,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (performanceState == WorkerPerformanceCardState.Unavailable && onRetryPerformance != null) {
            TextButton(
                onClick = onRetryPerformance,
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                modifier = Modifier.height(32.dp)
            ) {
                Text(
                    text = stringResource(R.string.provider_card_retry_performance),
                    fontSize = 11.sp
                )
            }
        }
    }
}

@Composable
private fun ProviderCardFact(text: String, modifier: Modifier, fontSize: androidx.compose.ui.unit.TextUnit) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(6.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
    ) {
        Text(
            text = text,
            modifier = Modifier.padding(horizontal = 7.dp, vertical = 5.dp),
            fontSize = fontSize,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

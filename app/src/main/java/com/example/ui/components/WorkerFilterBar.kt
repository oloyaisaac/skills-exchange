package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.FilterList
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.WorkerFilter
import com.example.data.db.ServiceProviderEntity
import com.example.ui.theme.*

/**
 * Requirement 41: the filter controls, and the empty state that explains a filter which found nothing.
 *
 * DESIGNED FOR A FIRST-TIME SMARTPHONE USER, WHICH SETS every decision here.
 *
 *   - every control is a labelled chip, not an icon-only toggle, because a funnel icon means nothing to
 *     somebody who has not used a filter before;
 *   - the active state is carried in WORDS as well as colour (a chip reads "Verified only" when on), so
 *     nothing depends on colour alone;
 *   - the sort control names what it does ("Cheapest first"), never "Sort: price ↑";
 *   - "Clear filters" appears only when something is actually filtered, so it is never a dead control.
 *
 * THE EMPTY STATE IS THE POINT.
 *
 * It is computed by `WorkerFilter.explainEmpty`, which RE-RUNS the filter with each constraint dropped and
 * reports how many workers that would actually show. So the sentence is a measured fact about this list,
 * not a generic "try broadening your search" -- and when no single relaxation would help, it says that
 * instead of offering advice that would not work.
 *
 * There is no placeholder row and no "suggested" stranger dressed up as a result: the brief forbids fake
 * search results, and the fastest way to break a person's trust in a marketplace is to show them a worker
 * who does not exist.
 */
@Composable
fun WorkerFilterBar(
    criteria: WorkerFilter.Criteria,
    onChange: (WorkerFilter.Criteria) -> Unit,
    availableCategories: List<String>,
    availableDistricts: List<String>
) {
    var expanded by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            TextButton(onClick = { expanded = !expanded }, contentPadding = PaddingValues(horizontal = 8.dp)) {
                Icon(Icons.Outlined.FilterList, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (criteria.isEmpty) {
                        stringResource(R.string.filter_open)
                    } else {
                        stringResource(R.string.filter_open_active)
                    },
                    fontSize = 12.sp
                )
            }
            if (!criteria.isEmpty) {
                TextButton(onClick = { onChange(WorkerFilter.Criteria()) }) {
                    Text(stringResource(R.string.filter_clear), fontSize = 12.sp, color = Slate500)
                }
            }
        }

        if (expanded) {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                // Verified: the single most valuable narrowing on a platform where strangers hire strangers.
                FilterChip(
                    selected = criteria.verifiedOnly,
                    onClick = { onChange(criteria.copy(verifiedOnly = !criteria.verifiedOnly)) },
                    label = { Text(stringResource(R.string.filter_verified), fontSize = 12.sp) }
                )
                FilterChip(
                    selected = criteria.availableNowOnly,
                    onClick = { onChange(criteria.copy(availableNowOnly = !criteria.availableNowOnly)) },
                    label = { Text(stringResource(R.string.filter_available), fontSize = 12.sp) }
                )
                // Rating as a chip rather than a slider: "4 stars and up" is a decision a person can make,
                // and a slider invites fiddling that produces a number nobody meant.
                FilterChip(
                    selected = criteria.minRating != null,
                    onClick = {
                        onChange(criteria.copy(minRating = if (criteria.minRating == null) 4.0 else null))
                    },
                    label = { Text(stringResource(R.string.filter_rating), fontSize = 12.sp) }
                )
                FilterChip(
                    selected = criteria.maxHourlyRate != null,
                    onClick = {
                        onChange(
                            criteria.copy(
                                maxHourlyRate = if (criteria.maxHourlyRate == null) 30_000.0 else null
                            )
                        )
                    },
                    label = { Text(stringResource(R.string.filter_price), fontSize = 12.sp) }
                )
            }

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                availableCategories.take(8).forEach { category ->
                    FilterChip(
                        selected = criteria.category == category,
                        onClick = {
                            onChange(criteria.copy(category = if (criteria.category == category) null else category))
                        },
                        label = { Text(category, fontSize = 12.sp) }
                    )
                }
            }

            if (availableDistricts.isNotEmpty()) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    availableDistricts.take(8).forEach { district ->
                        FilterChip(
                            selected = criteria.district == district,
                            onClick = {
                                onChange(
                                    criteria.copy(district = if (criteria.district == district) null else district)
                                )
                            },
                            label = { Text(district, fontSize = 12.sp) }
                        )
                    }
                }
            }

            // Sort named in plain words, never an arrow glyph.
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(stringResource(R.string.filter_sort_label), fontSize = 11.sp, color = Slate500)
                WorkerFilter.Sort.entries.forEach { sort ->
                    TextButton(
                        onClick = { onChange(criteria.copy(sort = sort)) },
                        contentPadding = PaddingValues(horizontal = 6.dp)
                    ) {
                        Text(
                            text = when (sort) {
                                WorkerFilter.Sort.RELEVANCE -> stringResource(R.string.filter_sort_relevance)
                                WorkerFilter.Sort.RATING -> stringResource(R.string.filter_sort_rating)
                                WorkerFilter.Sort.PRICE_LOW -> stringResource(R.string.filter_sort_price)
                                WorkerFilter.Sort.EXPERIENCE -> stringResource(R.string.filter_sort_experience)
                            },
                            fontSize = 11.sp,
                            fontWeight = if (criteria.sort == sort) FontWeight.Bold else FontWeight.Normal,
                            color = if (criteria.sort == sort) SignalBlue else Slate500
                        )
                    }
                }
            }
        }
    }
}

/**
 * The empty state for discovery.
 *
 * `explanation` comes from `WorkerFilter.explainEmpty`, which measured which constraint is doing the
 * excluding. When it offers a suggestion, TAPPING IT applies that relaxation -- so the person is not told
 * what to do and then left to find the control.
 */
@Composable
fun NoWorkersFound(
    explanation: WorkerFilter.EmptyExplanation?,
    onRelax: (WorkerFilter.Suggestion) -> Unit,
    onClearFilters: () -> Unit,
    onRequestHelp: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(24.dp)
            .background(Slate100, RoundedCornerShape(14.dp))
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = stringResource(R.string.empty_no_workers_title),
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            color = Slate900
        )

        // One sentence per cause. The distinction matters: "we do not cover there yet" is an honest answer
        // about the platform, while "your budget is too low" is an answer about the person's filter, and
        // telling someone the wrong one sends them to fix something that is not broken.
        Text(
            text = when (explanation?.cause) {
                WorkerFilter.EmptyCause.NO_WORKERS_AT_ALL -> stringResource(R.string.empty_no_workers_at_all)
                WorkerFilter.EmptyCause.NOTHING_IN_THIS_AREA -> stringResource(R.string.empty_nothing_in_area)
                WorkerFilter.EmptyCause.NONE_AVAILABLE_NOW -> stringResource(R.string.empty_none_available)
                WorkerFilter.EmptyCause.COMBINATION_TOO_NARROW -> stringResource(R.string.empty_combination)
                WorkerFilter.EmptyCause.FILTERS_TOO_NARROW, null -> stringResource(R.string.empty_filters)
            },
            fontSize = 12.5.sp,
            color = Slate600,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center
        )

        // Only relaxations that would actually show somebody. A suggestion list containing a suggestion
        // that changes nothing is worse than no suggestion list.
        explanation?.suggestions?.take(2)?.forEach { suggestion ->
            OutlinedButton(
                onClick = { onRelax(suggestion) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text(
                    text = relaxationLabel(suggestion),
                    fontSize = 12.sp,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                )
            }
        }

        if (explanation?.cause != WorkerFilter.EmptyCause.NO_WORKERS_AT_ALL) {
            TextButton(onClick = onClearFilters) {
                Text(stringResource(R.string.empty_clear_all), fontSize = 12.sp, color = Slate500)
            }
        }

        // The last resort, and it is a real route rather than a dead end: ask for help.
        TextButton(onClick = onRequestHelp) {
            Text(stringResource(R.string.empty_request_help), fontSize = 12.sp, color = SignalBlue)
        }
    }
}

/** A relaxation in the person's words, including how many workers it would show. */
@Composable
private fun relaxationLabel(suggestion: WorkerFilter.Suggestion): String {
    val count = suggestion.wouldShow
    return when (suggestion.reason) {
        WorkerFilter.Reason.PRICE -> stringResource(R.string.relax_price, count)
        WorkerFilter.Reason.RATING -> stringResource(R.string.relax_rating, count)
        WorkerFilter.Reason.UNAVAILABLE -> stringResource(R.string.relax_availability, count)
        WorkerFilter.Reason.UNVERIFIED -> stringResource(R.string.relax_verified, count)
        WorkerFilter.Reason.EXPERIENCE -> stringResource(R.string.relax_experience, count)
        WorkerFilter.Reason.LOCATION -> stringResource(R.string.relax_location, count)
        WorkerFilter.Reason.CATEGORY -> stringResource(R.string.relax_category, count)
    }
}

/** Helper the host uses to derive the chip lists from the real data, so no option is ever empty. */
fun availableCategoriesOf(providers: List<ServiceProviderEntity>): List<String> =
    providers.map { it.category }.filter { it.isNotBlank() }.distinct().sorted()

fun availableDistrictsOf(providers: List<ServiceProviderEntity>): List<String> =
    providers.map { it.neighborhood }.filter { it.isNotBlank() }.distinct().sorted()

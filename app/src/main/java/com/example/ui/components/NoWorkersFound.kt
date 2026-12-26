package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.WorkerFilter
import com.example.ui.theme.*

/**
 * Requirement 41: the designed empty state for discovery.
 *
 * Split out from the filter controls when those were removed. The controls were a mistake: `FilterBar`
 * already sits above the Providers tab and owns category, radius, verified and price, so rendering them a
 * second time inside the tab gave one screen two sets of the same switches writing two different pieces of
 * state. The ENGINE and the EXPLANATION were the valuable parts and they are kept; the duplicate controls
 * are gone, and the criteria are derived from the state the real controls already write.
 *
 * No placeholder worker is ever shown here and no "suggested" stranger is dressed up as a result: the brief
 * forbids fake search results, and a marketplace that invents a worker has broken the one thing it sells.
 */

/**
 * The empty state for discovery.
 *
 * `explanation` comes from `WorkerFilter.explainEmpty`, which measured which constraint is doing the
 * excluding. When it offers a suggestion, TAPPING IT applies that relaxation -- so the person is not told
 * what to do and then left to find the control.
 */
/**
 * The two discovery controls `FilterBar` has no equivalent for: availability and sort order.
 *
 * Deliberately tiny. Category, radius, verified and price are owned by `FilterBar` above the tab, and
 * duplicating them was the mistake this file already records. These two are genuinely absent from it --
 * `FilterState` could not express "only workers available right now", and had no notion of ordering at all,
 * so discovery was always in whatever order the database returned.
 *
 * Words, not icons: "Available now" and "Cheapest first" are readable on first sight, which a funnel and a
 * pair of arrows are not.
 */
@Composable
fun DiscoveryControls(
    availableNowOnly: Boolean,
    onToggleAvailableNow: () -> Unit,
    sort: WorkerFilter.Sort,
    onSortChange: (WorkerFilter.Sort) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        FilterChip(
            selected = availableNowOnly,
            onClick = onToggleAvailableNow,
            label = { Text(stringResource(R.string.filter_available), fontSize = 11.sp) }
        )
        // One button that cycles, rather than four that all fit badly on a narrow screen. The label is the
        // current order, so the control states what is happening instead of what tapping would do.
        TextButton(
            onClick = {
                val order = WorkerFilter.Sort.entries
                onSortChange(order[(order.indexOf(sort) + 1) % order.size])
            },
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
                color = SignalBlue
            )
        }
    }
}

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

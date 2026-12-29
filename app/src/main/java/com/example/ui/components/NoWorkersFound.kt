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
 * Requirement 41: honest provider-discovery empty state.
 *
 * Active discovery criteria are taxonomy category plus cached district; the Room feed also retains a legacy
 * cached-KYC gate. That gate is not current proof, and listed cards render verification as unconfirmed.
 * Radius, rate, selectable trust, availability, reputation and experience filters/ranking remain disabled
 * until current public evidence is available. No placeholder worker is ever shown here.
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

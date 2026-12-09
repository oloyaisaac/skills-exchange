package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.SignalBlue
import com.example.ui.theme.Slate200
import com.example.ui.theme.Slate500
import com.example.ui.theme.Slate900
import com.example.util.CurrencyRegion

/**
 * REG-007: the browse filter sheet.
 *
 * Two defects meet here, and fixing either alone would have left the other:
 *
 * 1. `FilterBar`'s filter button has always called `setFilterDrawerOpen(true)`, and NOTHING rendered
 *    `isFilterDrawerOpen`. The button opened nothing. This sheet is what it opens.
 * 2. `minRate` and `maxRate` are applied to every provider in the feed (`VM` matches each provider's
 *    rate against the band) and NOTHING set them from the UI. N3 widened the default band to
 *    0..10,000,000 to stop the feed being permanently empty, which cured the symptom and left the
 *    question unanswerable: a resident who wants someone under 150,000 UGX could not ask.
 *
 * The rate control is a MAXIMUM, not a min/max pair. That is a deliberate product decision, matching
 * how a resident actually thinks ("I can spend this much"), and it matches the one lever that was
 * needed to fix N3 while staying understandable. `setRateRange` still takes both bounds, so a minimum
 * can be added later without changing the view model.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrowseFilterSheet(
    isOpen: Boolean,
    maxRate: Double,
    activeRegion: CurrencyRegion = CurrencyRegion.currentRegion,
    onApplyRate: (Double, Double) -> Unit = { _, _ -> },
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    // The slider is a fraction of the ceiling so its resolution does not depend on how large the
    // ceiling is. Seeded from the applied maximum so reopening shows what is in force, not zero.
    val ceiling = RATE_CEILING_UGX
    var draftMax by remember(maxRate, isOpen) {
        mutableDoubleStateOf(maxRate.coerceIn(0.0, ceiling))
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = stringResource(R.string.filter_sheet_title),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.8.sp,
                color = Slate500
            )

            Text(
                text = stringResource(R.string.filter_rate_title),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Slate500,
                modifier = Modifier.padding(top = 4.dp)
            )

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(1.dp, Slate200),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (draftMax >= ceiling) {
                            stringResource(R.string.filter_rate_any)
                        } else {
                            // Formatted through the same helper the rest of the app uses, so the
                            // number on this slider is the number on the provider cards it filters.
                            stringResource(
                                R.string.filter_rate_label,
                                CurrencyRegion.format(draftMax, activeRegion)
                            )
                        },
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate900
                    )
                }
            }

            Slider(
                value = draftMax.toFloat(),
                onValueChange = { draftMax = it.toDouble() },
                valueRange = 0f..ceiling.toFloat(),
                // Snapped to 10,000 UGX so a thumb drag lands on a number a person would say out
                // loud, and so the label does not flicker through unreadable values.
                steps = (ceiling / RATE_STEP_UGX).toInt() - 1,
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = stringResource(R.string.filter_rate_hint),
                fontSize = 11.sp,
                color = Slate500
            )

            TextButton(onClick = { draftMax = ceiling }) {
                Text(stringResource(R.string.filter_clear_rate), fontSize = 12.sp)
            }

            Spacer(modifier = Modifier.height(4.dp))

            Button(
                onClick = {
                    // min is 0: the band's lower bound constrains nothing, and inventing a minimum
                    // the user did not ask for would hide cheap providers without saying so.
                    onApplyRate(0.0, if (draftMax >= ceiling) ceiling else draftMax)
                    onDismiss()
                },
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(6.dp),
                colors = ButtonDefaults.buttonColors(containerColor = SignalBlue)
            ) {
                Text(stringResource(R.string.filter_done), fontWeight = FontWeight.Bold)
            }

            OutlinedButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.filter_dismiss))
            }
        }
    }
}

/**
 * The top of the rate band. Matches `FilterState`'s default `maxRate` in the view model -- if that
 * default moves, this must move with it or "Any price" would hide providers the default admits.
 */
private const val RATE_CEILING_UGX = 10_000_000.0

/**
 * The slider step: 50,000 UGX, giving 199 discrete positions across the band.
 *
 * 10,000 was the first value and it is wrong for a thumb: 999 steps means a one-pixel drag jumps
 * several thousand shillings and the number under the thumb is unreadable while moving. 50,000 is
 * coarser than the gap between any two seeded rates, so it cannot exclude a provider a finer step
 * would have admitted, while landing on figures a person says out loud.
 */
private const val RATE_STEP_UGX = 50_000.0

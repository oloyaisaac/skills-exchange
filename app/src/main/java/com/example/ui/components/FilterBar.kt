package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FilterList
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import com.example.R
import com.example.data.db.ServiceTaxonomyCatalog
import com.example.ui.theme.*

@Composable
fun FilterBar(
    selectedCategory: String?,
    onCategorySelect: (String?) -> Unit,
    onOpenFilterDrawer: () -> Unit,
    modifier: Modifier = Modifier
) {
    // Category chips come from the taxonomy. Family-level filtering is intentionally omitted until
    // provider rows carry an authoritative public skill-family field; a visual chip with a no-op
    // callback would falsely imply that it had narrowed the results.
    val categories = ServiceTaxonomyCatalog.categories

    Surface(
        color = MaterialTheme.colorScheme.surface,
        modifier = modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp)
        ) {
            // Category Scrollable Row
            //
            // OBS-010: this rail scrolls, and nothing said so -- the last chip simply ended at the screen
            // edge, half-drawn ("Gardening" in `03`/`04`, "Cle…" in `05`). A chip cut by the viewport
            // reads as a broken chip, not as "there is more to the right".
            //
            // Compose has no `showsScroll` for a plain `Row`, so the affordance is a trailing inset: the
            // content is padded PAST the last chip, so the viewport can always come to rest in the gutter
            // beside it rather than through it.
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(start = 10.dp, end = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Filter Drawer Trigger Button
                IconButton(
                    onClick = onOpenFilterDrawer,
                    // R12-P2-04: a 24dp hit target. The visual treatment stays; the touch area grows.
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .widthIn(min = 48.dp)
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(6.dp))
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(6.dp))
                ) {
                    Icon(
                        imageVector = Icons.Default.FilterList,
                        contentDescription = "Filters",
                        tint = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.size(13.dp)
                    )
                }

                // All Categories Chip
                FilterChip(
                    selected = selectedCategory == null,
                    onClick = { onCategorySelect(null) },
                    label = { Text(stringResource(R.string.filterbar_all_skills), fontSize = 10.sp, fontWeight = FontWeight.Bold) },
                    modifier = Modifier.heightIn(min = 48.dp).height(34.dp),
                    shape = RoundedCornerShape(6.dp),
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.onSurface,
                        selectedLabelColor = MaterialTheme.colorScheme.surface,
                        containerColor = MaterialTheme.colorScheme.surfaceVariant,
                        labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                    ),
                    border = FilterChipDefaults.filterChipBorder(
                        enabled = true,
                        selected = selectedCategory == null,
                        borderColor = MaterialTheme.colorScheme.outline,
                        selectedBorderColor = MaterialTheme.colorScheme.onSurface
                    )
                )

                // Individual Category Chips
                categories.forEach { category ->
                    val isSelected = selectedCategory?.equals(category, ignoreCase = true) == true
                    FilterChip(
                        selected = isSelected,
                        onClick = { onCategorySelect(if (isSelected) null else category) },
                        label = { Text(category, fontSize = 10.sp, fontWeight = FontWeight.SemiBold) },
                        modifier = Modifier.heightIn(min = 48.dp).height(34.dp),
                        shape = RoundedCornerShape(6.dp),
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = SignalBlue,
                            selectedLabelColor = Color.White,
                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                            labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                        ),
                        border = FilterChipDefaults.filterChipBorder(
                            enabled = true,
                            selected = isSelected,
                            borderColor = MaterialTheme.colorScheme.outline,
                            selectedBorderColor = SignalBlue
                        )
                    )
                }

            }

            HorizontalDivider(
                modifier = Modifier.padding(vertical = 3.dp),
                thickness = 1.dp,
                // T48: was Slate100 (#F1F5F9), a near-white tint that is wrong in dark mode.
                color = MaterialTheme.colorScheme.outlineVariant
            )

            // Trust-sensitive filters stay unavailable until a current public source is wired.
            Text(
                text = stringResource(R.string.filter_live_filters_unavailable_short),
                fontSize = 10.sp,
                color = Slate500,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 6.dp)
            )
        }
    }
}

package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.FilterList
import androidx.compose.material.icons.filled.VerifiedUser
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
    selectedFamily: String? = null,
    onFamilySelect: (String?) -> Unit = {},
    selectedRadius: Double,
    onRadiusSelect: (Double) -> Unit,
    onlyVerified: Boolean,
    onToggleVerified: () -> Unit,
    onOpenFilterDrawer: () -> Unit,
    modifier: Modifier = Modifier
) {
    // T12: these seven chips were hardcoded and did not correspond to anything coherent --
    // "Cleaning" was a catalogue category, five were skill families, and "Mechanic" was not a
    // catalogue word at all. No chip could reach the Technology, Automotive or Personal categories,
    // so 72 of the 125 services were unreachable from the dashboard. The chips are the catalogue's
    // own five categories now, and selecting one reveals its families (see below).
    val categories = ServiceTaxonomyCatalog.categories
    val radiusOptions = listOf(0.5, 2.0, 5.0, 10.0)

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
            // beside it rather than through it. The family rail below this one already ends with 16dp on
            // the right for the same reason; this rail used a symmetric 10dp and had no such gutter.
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

                // T12 / OBS-010: the selected category's skill families, so a resident reaches a
                // service rather than a broad bucket. The previous rail also clipped its final chip
                // at the right edge with no way to tell a list continued; the trailing spacer plus
                // the scrollable row keeps the last chip fully clear of the edge.
                val selectedFamilies = selectedCategory
                    ?.let { ServiceTaxonomyCatalog.familiesIn(it) }
                    .orEmpty()
                if (selectedFamilies.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(start = 10.dp, end = 16.dp, top = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        selectedFamilies.forEach { family ->
                            val isSelected = selectedFamily?.equals(family, ignoreCase = true) == true
                            FilterChip(
                                selected = isSelected,
                                onClick = { onFamilySelect(if (isSelected) null else family) },
                                label = {
                                    Text(family, fontSize = 10.sp, fontWeight = FontWeight.Medium)
                                },
                                modifier = Modifier.heightIn(min = 48.dp).height(34.dp),
                                shape = RoundedCornerShape(6.dp),
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = SignalBlueDark,
                                    selectedLabelColor = Color.White,
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                ),
                                border = FilterChipDefaults.filterChipBorder(
                                    enabled = true,
                                    selected = isSelected,
                                    borderColor = MaterialTheme.colorScheme.outline,
                                    selectedBorderColor = SignalBlueDark
                                )
                            )
                        }
                        // trailing breathing room so the final chip is never flush to the edge
                        Spacer(Modifier.width(8.dp))
                    }
                }
            }

            HorizontalDivider(
                modifier = Modifier.padding(vertical = 3.dp),
                thickness = 1.dp,
                // T48: was Slate100 (#F1F5F9), a near-white tint that is wrong in dark mode.
                color = MaterialTheme.colorScheme.outlineVariant
            )

            // Radius & Verification Quick Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Radius Options
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = stringResource(R.string.filterbar_radius),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = Slate500
                    )
                    radiusOptions.forEach { r ->
                        val isSelected = selectedRadius == r
                        Surface(
                            onClick = { onRadiusSelect(r) },
                            shape = RoundedCornerShape(4.dp),
                            color = if (isSelected) SignalBlueLight else MaterialTheme.colorScheme.surfaceVariant,
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (isSelected) SignalBlue else MaterialTheme.colorScheme.outline
                            )
                        ) {
                            Text(
                                text = stringResource(R.string.filterbar_if_r_1_0_0_0),
                                fontSize = 10.sp,
                                fontWeight = if (isSelected) FontWeight.ExtraBold else FontWeight.SemiBold,
                                color = if (isSelected) SignalBlueDark else MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                // Verified Toggle Chip
                Surface(
                    onClick = onToggleVerified,
                    shape = RoundedCornerShape(4.dp),
                    color = if (onlyVerified) IndustrialEmeraldLight else MaterialTheme.colorScheme.surfaceVariant,
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (onlyVerified) IndustrialEmerald else MaterialTheme.colorScheme.outline
                    )
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.VerifiedUser,
                            contentDescription = "Verified",
                            tint = if (onlyVerified) IndustrialEmerald else Slate500,
                            modifier = Modifier.size(11.dp)
                        )
                        Text(
                            text = stringResource(R.string.filterbar_verified_only),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (onlyVerified) IndustrialEmeraldDark else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

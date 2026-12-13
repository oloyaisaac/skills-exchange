package com.example.ui.components

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ListAlt
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.ui.graphics.vector.ImageVector
import com.example.util.MobileTab

/**
 * REM-003: the bar icon for each destination.
 *
 * Kept out of [MobileTab] because that type has no Android imports and is unit-tested without a
 * device; kept out of `MainScreen` because a `when` there is one more place a new destination has to
 * be remembered, and forgetting it is a compile error this file absorbs in one spot instead.
 */
val MobileTab.icon: ImageVector
    get() = when (this) {
        MobileTab.Providers -> Icons.Outlined.ListAlt
        MobileTab.Map -> Icons.Outlined.Map
        MobileTab.Jobs -> Icons.Outlined.WorkOutline
    }

package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.SpecialistSearch
import com.example.ui.theme.*

/**
 * T11 / OBS-008: the persistent "find a specialist" field.
 *
 * The dashboard had no search affordance at all: the header was menu, location and bell, and the
 * next element was a row of category chips. Searching existed only behind a modal icon, so the
 * product's first value proposition -- *find trusted specialists near you* -- was not reachable from
 * the first screen.
 *
 * This is a bar, not a modal. It stays on screen, it is always the second thing the eye reaches, and
 * it states what it does ("Find a specialist") rather than showing a bare magnifier.
 *
 * States it handles explicitly, because each one previously looked like the others:
 *  - idle: placeholder, no results claimed
 *  - too short: a hint to keep typing, not an empty list (an empty list reads as "nothing exists")
 *  - searching: an inline progress indicator, not a full-screen spinner
 *  - results / no results: the caller renders those below
 */
@Composable
fun SpecialistSearchBar(
    query: String,
    onQueryChange: (String) -> Unit,
    onClear: () -> Unit,
    modifier: Modifier = Modifier,
    isSearching: Boolean = false,
    resultCount: Int? = null
) {
    val keyboard = LocalSoftwareKeyboardController.current
    val active = SpecialistSearch.isActive(query)

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(10.dp))
                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp))
                .semantics { contentDescription = "Find a specialist" },
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = Icons.Default.Search,
                contentDescription = null,
                tint = Slate500,
                modifier = Modifier.padding(start = 10.dp).size(18.dp)
            )
            TextField(
                value = query,
                onValueChange = onQueryChange,
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp),
                placeholder = {
                    Text(
                        "Find a specialist",
                        fontSize = 13.sp,
                        color = Slate500
                    )
                },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { keyboard?.hide() }),
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = Color.Transparent,
                    unfocusedContainerColor = Color.Transparent,
                    focusedIndicatorColor = Color.Transparent,
                    unfocusedIndicatorColor = Color.Transparent,
                    focusedTextColor = MaterialTheme.colorScheme.onSurface,
                    unfocusedTextColor = MaterialTheme.colorScheme.onSurface
                ),
                textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp)
            )

            when {
                isSearching -> CircularProgressIndicator(
                    modifier = Modifier.padding(end = 10.dp).size(16.dp),
                    strokeWidth = 2.dp,
                    color = SignalBlue
                )
                query.isNotEmpty() -> IconButton(
                    onClick = {
                        onClear()
                        keyboard?.hide()
                    },
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Close,
                        contentDescription = "Clear search",
                        tint = Slate500,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }

        // Honest sub-states. Each says something different, because they mean different things.
        when {
            query.isNotEmpty() && !active -> HintRow(
                "Type at least ${SpecialistSearch.MIN_QUERY_LENGTH} letters to search"
            )
            active && resultCount != null && resultCount == 0 && !isSearching -> HintRow(
                "No specialists match \"$query\". Try a trade, a name or a place."
            )
            active && resultCount != null && resultCount > 0 -> HintRow(
                "$resultCount specialist${if (resultCount == 1) "" else "s"} found"
            )
        }
    }
}

@Composable
private fun HintRow(text: String) {
    Text(
        text = text,
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        color = Slate500,
        modifier = Modifier.padding(start = 16.dp, bottom = 4.dp)
    )
}

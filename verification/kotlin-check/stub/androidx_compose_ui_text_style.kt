package androidx.compose.ui.text.style

/**
 * GAP-007 AC4: `TextOverflow`, in the package it is really declared in
 * (`androidx.compose.ui.text.style`), so a sheet's import is checked rather than guessed.
 *
 * A list of user-supplied report descriptions needs it: an unbounded string in a row grows the row
 * instead of ellipsising, which is a layout defect the compiler would not otherwise see.
 */
enum class TextOverflow { Clip, Ellipsis, Visible }

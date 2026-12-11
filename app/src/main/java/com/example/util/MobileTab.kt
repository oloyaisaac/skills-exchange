package com.example.util

/**
 * REM-003, "navigation typed": the app's primary destination was a bare `String`.
 *
 * `activeMobileTab` held `"List"`, `"Map"` or `"Jobs"` -- a `MutableStateFlow<String>` whose only
 * writer took a `String` from a tap handler, and whose readers were `when (activeMobileTab) { ... }`
 * blocks in `MainScreen` with a bare `else ->` branch. Nothing tied the three strings together. The
 * errors that shape makes possible are all silent:
 *
 *   - a typo in a tab id renders the `else` branch -- the provider list -- so tapping "Jobs" and
 *     getting the provider list looks like a layout bug rather than a wrong word;
 *   - a fourth destination added to the bar but forgotten in one of the two `when` blocks renders
 *     the `else` branch on one layout and the right thing on the other;
 *   - `activeMobileTab == "List"` is true both when the user chose the list and when the value is
 *     anything unrecognised that happens to be compared against `"List"`, so "is the List tab
 *     selected" and "is this a valid tab" were the same question by accident.
 *
 * This is the destination as a closed set. [id] is the wire value the UI bar is keyed by, and
 * [fromId] is deliberately total over the *stored* domain and `null` outside it: an unknown value has
 * to be handled by the caller rather than quietly becoming the list.
 *
 * Kept in `util` with no Android imports so it is unit-testable without a device, matching
 * [DistrictVocabulary] and [JobStatusVocabulary].
 */
sealed interface MobileTab {

    /**
     * Stable identifier for this destination. This is what the bottom bar compares against and what
     * `rememberSaveable` would persist, so it is a contract: do not rename one without deciding what
     * happens to a value already saved on a device.
     */
    val id: String

    /** Human-readable name, for `contentDescription` and for error text that names the tab. */
    val label: String

    /**
     * The provider list.
     *
     * NOT named `List`: inside this type that name resolves to the nested object, shadowing
     * `kotlin.collections.List` and making every ordinary list declaration in the file ambiguous --
     * which is why [entries] had to be written as a fully-qualified `kotlin.collections.List`. The
     * destination is the provider list; "Providers" is what it is, "List" was a layout mode.
     */
    data object Providers : MobileTab {
        override val id: String = "Providers"
        override val label: String = "Providers"
    }

    data object Map : MobileTab {
        override val id: String = "Map"
        override val label: String = "Map View"
    }

    data object Jobs : MobileTab {
        override val id: String = "Jobs"
        override val label: String = "Job Status"
    }

    companion object {
        /** Every destination, in the order the bottom bar shows them. */
        val entries: List<MobileTab> = listOf(Providers, Map, Jobs)

        /** The destination shown before the user has chosen one. */
        val default: MobileTab = Providers

        /**
         * The destination an id names, or `null` if it names none of them.
         *
         * `null` rather than [default] on purpose: falling back here would recreate the bug this type
         * exists to prevent -- an unknown destination silently becoming the provider list. A caller
         * that wants the default can write `?: default` at the point where it knows that is right,
         * and a caller that wants to notice a corrupt value can tell the difference.
         *
         * NO PRODUCTION CALLER TODAY, and that is stated rather than implied: nothing persists the
         * selected tab, so the value never comes back as a string. This is the boundary for when it
         * does (a saved-instance-state restore, or a deep link), and it is what the tests below pin.
         * Writing it now keeps the decision -- refuse, do not fall back -- in one tested place
         * instead of being re-decided by whoever wires the restore up.
         *
         * Case-insensitive, because the ids are display-ish words and a stored or restored value may
         * have been normalised upstream. Surrounding whitespace is ignored for the same reason.
         */
        fun fromId(id: String?): MobileTab? {
            val trimmed = id?.trim().orEmpty()
            if (trimmed.isEmpty()) return null
            return entries.firstOrNull { it.id.equals(trimmed, ignoreCase = true) }
        }
    }
}

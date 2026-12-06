package com.example.util

/**
 * REM-054: the guarantor form's draft, in a form `rememberSaveable` can hold.
 *
 * The form asks for two guarantors — names, phone numbers, relationships, districts and four ID photos —
 * across two steps. Every one of those was a plain `remember`, so a rotation, a font-size change or a
 * display cutout reconfiguration (which recreates the Activity) silently emptied the form. On a phone
 * held sideways to photograph an ID, that is the normal case rather than the edge case.
 *
 * **Why a string and not a `Saver` of the data class.** `rememberSaveable` round-trips its value through
 * the Activity's saved bundle, so the value must be something a `Bundle` can hold. A `Uri` cannot
 * without `Parcelable` plumbing, and Kotlin data classes need a custom `Saver` for the same reason. One
 * flat `String` with a codec that is a pure function — and therefore testable without a device — is the
 * smaller thing to get right.
 *
 * The encoding is deliberately boring: fields joined by `\u001F` (the ASCII unit separator) and records
 * by `\u001E` (record separator). Both are control characters that cannot be typed into any of these
 * fields, so no value can forge a boundary. Escaping a user-typed separator would be the alternative,
 * and a codec that has to escape is a codec that will one day fail to.
 */
object GuarantorDraft {

    private const val FIELD = '\u001F'
    private const val RECORD = '\u001E'

    /** One guarantor, as the form holds it. `Uri` is kept as its string form for the codec. */
    data class Entry(
        val fullName: String = "",
        val phoneNumber: String = "",
        val relationship: String = "",
        val district: String = "",
        val idFrontUri: String = "",
        val idBackUri: String = ""
    )

    /** Everything the form must not lose. */
    data class Draft(
        val currentStep: Int = 1,
        val first: Entry = Entry(),
        val second: Entry = Entry()
    )

    /**
     * Encode a draft for `rememberSaveable`.
     *
     * Any control character that a hostile or pasted value *did* contain is stripped rather than
     * escaped: these are single-line fields, and a value carrying a record separator is not something
     * the form should be preserving faithfully.
     */
    fun encode(draft: Draft): String {
        val step = draft.currentStep.coerceIn(1, 2)
        // Records are the two guarantors; fields within a record are separated by FIELD. The step is
        // carried as the first field of the first record rather than as a third record, so the shape is
        // always "one step + two entries".
        return listOf(
            listOf(step.toString()) + entryFields(draft.first),
            entryFields(draft.second)
        ).joinToString(RECORD.toString()) { record ->
            record.joinToString(FIELD.toString()) { clean(it) }
        }
    }

    /**
     * Decode, returning a blank draft rather than throwing on anything malformed.
     *
     * This runs during composition, from a bundle written by a previous process. A crash here would be
     * a crash on open after an OS-initiated kill, which is worse than an empty form: the user has
     * already lost the data either way, and one of those outcomes closes the app.
     */
    fun decode(encoded: String?): Draft {
        if (encoded.isNullOrEmpty()) return Draft()
        val records = encoded.split(RECORD)
        if (records.size != 2) return Draft()
        val first = records[0].split(FIELD)
        val second = records[1].split(FIELD)
        // 7 fields in the first record (step + one guarantor), 6 in the second. Anything else is a
        // bundle from a different version of this form, and a blank draft is the safe answer.
        if (first.size != 7 || second.size != 6) return Draft()

        fun entry(parts: List<String>, offset: Int) = Entry(
            fullName = parts[offset],
            phoneNumber = parts[offset + 1],
            relationship = parts[offset + 2],
            district = parts[offset + 3],
            idFrontUri = parts[offset + 4],
            idBackUri = parts[offset + 5]
        )

        val step = first[0].toIntOrNull() ?: 1
        return Draft(
            currentStep = step.coerceIn(1, 2),
            first = entry(first, 1),
            second = entry(second, 0)
        )
    }

    private fun entryFields(entry: Entry): List<String> = listOf(
        entry.fullName,
        entry.phoneNumber,
        entry.relationship,
        entry.district,
        entry.idFrontUri,
        entry.idBackUri
    )

    private fun clean(value: String): String =
        value.filter { it != FIELD && it != RECORD }
}

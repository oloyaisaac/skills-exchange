package com.example.util

/**
 * Canonical Room money representation: signed [Long] integer minor units, with 100 minor units per
 * major UGX unit. Stored money arithmetic uses integers; formatting is display-only. Legacy/server
 * major-unit numbers are accepted only at explicit compatibility edges and must be converted back
 * exactly before becoming stored or actionable values.
 *
 * The current source declares Room schema v37. Its v35→36 migration converts the 16 authorized REAL
 * money-shaped fields only when the original SQLite INTEGER/REAL value has an exact, safe
 * minor-unit representation. Otherwise the target entity field stays NULL and the original SQLite
 * storage class/value is retained in `money_amount_recovery`. The v36→37 migration makes legacy
 * wallet/quote amounts nullable, nulls only values whose typed recovery proves placeholder
 * provenance, and preserves unknown/unmarked values. Unrepresentable values remain unavailable to
 * money-sensitive operations; nothing is rounded, zeroed, clamped, historically repriced, or
 * inferred from wallet displays. Wallet ledger and withdrawal amounts remain integer minor units;
 * profile balance-display fields are never cashout authority. Quote and dispute recovery remain
 * separate because they predate the v35→36 general recovery table.
 *
 * The Room-generated v37 schema is committed at
 * `app/schemas/com.example.data.db.AppDatabase/37.json`. Android CI run 50465164175 compiled
 * the database and passed the migration-chain, quote/wallet unit tests, lint, coverage, and release
 * build. This is implementation validation, not independent R04 approval or financial enablement;
 * condition 6 and the separate Firestore/callable compatibility review remain open.
 *
 * The compatibility helper [toMinorUnits] deliberately rounds new major-unit input and must not
 * be used to migrate historical SQLite values. Use [toMinorUnitsExact] at legacy/wire boundaries.
 *
 * The reviewer condition also mentions time; this class does not authorize or change time
 * representation. The separate time contract remains outside this money migration.
 */
object Money {

    /** Minor units in one major unit (1 UGX = 100 hundredths). */
    const val MINOR_UNITS_PER_UNIT: Long = 100L

    /** JavaScript-safe minor-unit boundary used by Firestore and provider-facing money contracts. */
    private const val MAX_SAFE_MINOR_UNITS: Long = 9_007_199_254_740_991L
    private const val MINOR_UNIT_DECIMAL_PLACES: Int = 2
    /**
     * Converts a requested/displayed amount to minor units, rounding half away from zero.
     * This matches the tie policy of the v27→v28 SQLite ROUND migration for binary-exact ties;
     * binary floating-point inputs near a decimal half remain subject to representation error.
     * Returns null for NaN, ±Infinity or values outside the safe range, so a corrupt or hostile
     * amount can never enter the ledger.
     */
    fun toMinorUnits(amount: Double): Long? {
        if (amount.isNaN() || amount.isInfinite()) return null
        val scaled = amount * MINOR_UNITS_PER_UNIT
        if (scaled > MAX_MINOR_UNITS.toDouble() || scaled < MIN_MINOR_UNITS.toDouble()) return null
        // Adding 0.5 directly can change an already-integral Double above 2^52.
        // Split integer and fractional parts before rounding so large odd integers stay intact.
        val magnitude = kotlin.math.abs(scaled)
        val whole = kotlin.math.floor(magnitude)
        val rounded = if (magnitude - whole >= 0.5) whole + 1.0 else whole
        return if (scaled < 0.0) -rounded.toLong() else rounded.toLong()
    }

    /**
     * Converts a legacy major-unit value only when it already has an exact representation in
     * hundredths. Unlike [toMinorUnits], this never rounds. Used by storage migrations and wire
     * boundaries where changing a historical amount would be a financial decision.
     *
     * `BigDecimal.valueOf` uses the canonical decimal representation of the Double, so ordinary
     * stored values such as `0.29` remain exactly convertible, while values such as `1.125` are
     * rejected instead of silently becoming `1.13`. The original SQLite value/type must be retained
     * in typed recovery when this returns null.
     */
    fun toMinorUnitsExact(amount: Double): Long? {
        if (amount.isNaN() || amount.isInfinite()) return null
        val minor = try {
            java.math.BigDecimal.valueOf(amount)
                .movePointRight(MINOR_UNIT_DECIMAL_PLACES)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        return minor.takeIf { it in -MAX_SAFE_MINOR_UNITS..MAX_SAFE_MINOR_UNITS }
    }

    /**
     * Exact legacy conversion for SQLite INTEGER storage-class values. This overload avoids routing
     * a 64-bit integer through Double, where values above 2^53 would silently lose information.
     */
    fun toMinorUnitsExact(amount: Long): Long? {
        val minor = try {
            java.math.BigDecimal.valueOf(amount)
                .movePointRight(MINOR_UNIT_DECIMAL_PLACES)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        return minor.takeIf { it in -MAX_SAFE_MINOR_UNITS..MAX_SAFE_MINOR_UNITS }
    }

    /** Display-only conversion back to major units. Never use the result for money arithmetic. */
    fun toMajorUnits(minorUnits: Long): Double =
        minorUnits.toDouble() / MINOR_UNITS_PER_UNIT.toDouble()

    /**
     * Converts to a legacy major-unit numeric wire field only if converting back recovers the exact
     * stored minor units. Some large safe `Long` values cannot preserve cents through IEEE-754.
     */
    fun toMajorUnitsExact(minorUnits: Long): Double? {
        if (minorUnits !in -MAX_SAFE_MINOR_UNITS..MAX_SAFE_MINOR_UNITS) return null
        val major = toMajorUnits(minorUnits)
        return major.takeIf { toMinorUnitsExact(it) == minorUnits }
    }

    /** `1234567` -> `"12,345.67"`. Deterministic, locale-independent. */
    fun format(minorUnits: Long): String {
        val negative = minorUnits < 0
        // Divide before taking absolute values: abs(Long.MIN_VALUE) overflows, while its
        // quotient and remainder by 100 are always safely representable as Long.
        val whole = kotlin.math.abs(minorUnits / MINOR_UNITS_PER_UNIT)
        val cents = kotlin.math.abs(minorUnits % MINOR_UNITS_PER_UNIT)
        val grouped = whole.toString().reversed().chunked(3).joinToString(",").reversed()
        val sign = if (negative) "-" else ""
        return sign + grouped + "." + cents.toString().padStart(2, '0')
    }

    /** `1234567` -> `"UGX 12,345.67"`. */
    fun formatUgx(minorUnits: Long): String = "UGX " + format(minorUnits)

    /**
     * A legacy REAL major-unit amount as text, for the surfaces that still read those columns
     * (quote rate, recurring rate, provider rate). Carries no currency symbol and no claim that the
     * number is authoritative: it is the smallest honest display of a field this class documents as
     * legacy. Null for NaN/±Infinity, so a corrupt value is never rendered as a price.
     *
     * This is presentation only. It does not convert, round for storage or make the value payable;
     * D-2026-11-20-15 lists the conversion work that remains.
     */
    fun legacyMajorUnitsText(amount: Double): String? {
        if (amount.isNaN() || amount.isInfinite()) return null
        val plain = java.math.BigDecimal.valueOf(amount).stripTrailingZeros().toPlainString()
        return if (plain == "-0") "0" else plain
    }

    /** Guards the `Long` range so an absurd amount is rejected instead of overflowing. */
    private val MAX_MINOR_UNITS: Long = Long.MAX_VALUE / 2
    private val MIN_MINOR_UNITS: Long = Long.MIN_VALUE / 2
}

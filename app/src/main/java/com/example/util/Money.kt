package com.example.util

/**
 * Wallet ledger and withdrawal amounts are stored as [Long] hundredths of a UGX.
 * Local cashout balance calculation reads the ledger, not the legacy profile balance columns.
 * Server-side decisions and provider payloads have their own contracts; this helper does not
 * establish an end-to-end representation or prove all settlement flows use minor units.
 *
 * Room schema v34 still stores these amounts as REAL: job_posts budget, materialsCost, safetyFee,
 * laborRate, laborTotal, materialsSubtotal, platformFee, grandTotal, emergencyAddonAmount,
 * materialAdvanceAmount, calloutFee and recurringNegotiatedRate; job_quotes proposedRate;
 * service_providers hourlyRate and walletBalanceDisplay; and
 * user_profiles walletBalanceDisplay. They are legacy fields, not necessarily editable quotes: for
 * example seeded jobs use constants, and job pricing is sent to Firestore where collection code
 * validates and uses it for payment decisions. Quote totals are stored as totalQuoteMinor INTEGER;
 * they are calculated from REAL rate and hours at submission, then rounded once into minor units.
 * Dispute resolution amounts are stored as nullable resolutionAmountMinor INTEGER; null requires
 * review, and their original legacy values are retained in dispute_amount_recovery. Quote, dispute, and wallet
 * recovery tables may contain original REAL values and are not used as payment authority.
 * The two walletBalanceDisplay columns (named walletBalance before migration 29→30) both default to 0.0 since F-3.1 and F-23.1; a DAO setter exists, and they are not known to
 * be synchronized with the ledger. They must not be used for cashout authorization.
 *
 * The schema guard is a heuristic: it checks money-shaped column names, direct Kotlin member
 * access and selected literal Room SQL patterns. It misses complex SQL, raw/dynamic SQL,
 * reflection, calculation provenance and other indirect money flows.
 * See D-2026-11-20-15 in DECISIONS.md for limitations and proposed migration work.
 */
object Money {

    /** Minor units in one major unit (1 UGX = 100 cents). */
    const val MINOR_UNITS_PER_UNIT: Long = 100L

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

    /** Display/interop conversion back to major units. Never used for arithmetic. */
    fun toMajorUnits(minorUnits: Long): Double =
        minorUnits.toDouble() / MINOR_UNITS_PER_UNIT.toDouble()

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

package com.example.util

import java.text.NumberFormat
import java.util.Locale

enum class CurrencyRegion(val code: String, val label: String, val symbol: String, val locale: Locale, val usesDecimals: Boolean) {
    UGANDA("UG", "UGX (Uganda)", "UGX", Locale("en", "UG"), false),
    KENYA("KE", "KES (Kenya)", "KES", Locale("sw", "KE"), false),
    TANZANIA("TZ", "TZS (Tanzania)", "TZS", Locale("sw", "TZ"), false),
    RWANDA("RW", "RWF (Rwanda)", "RF", Locale("rw", "RW"), false),
    USA("US", "USD (United States)", "$", Locale.US, true);

    companion object {
        var currentRegion: CurrencyRegion = UGANDA

        fun fromDistrictOrCountry(query: String): CurrencyRegion {
            val q = query.lowercase()
            return when {
                q.contains("uganda") || q.contains("kampala") || q.contains("kololo") || q.contains("bugolobi") || q.contains("nakasero") || q.contains("rubaga") || q.contains("nakawa") || q.contains("ug") -> UGANDA
                q.contains("kenya") || q.contains("nairobi") || q.contains("westlands") || q.contains("ke") -> KENYA
                q.contains("tanzania") || q.contains("dar") || q.contains("tz") -> TANZANIA
                q.contains("rwanda") || q.contains("kigali") || q.contains("rw") -> RWANDA
                q.contains("us") || q.contains("usa") || q.contains("dollar") -> USA
                else -> UGANDA
            }
        }

        /**
         * Formats a legacy major-unit value. New persisted money values must use [formatMinor].
         * Non-UGX regions are display-only approximations; the stored and payment unit stays UGX.
         */
        fun format(amountUgx: Double, region: CurrencyRegion = currentRegion): String {
            val wholeShillings = roundToWholeShillings(amountUgx)
            if (region == UGANDA) {
                return "UGX " + NumberFormat.getIntegerInstance(Locale.US).format(wholeShillings)
            }
            // Other regions are DISPLAY ONLY and explicitly approximate: the stored unit stays UGX.
            val localAmount = wholeShillings * REGION_DISPLAY_RATES.getValue(region)
            return if (region.usesDecimals) {
                "${region.symbol}${"%.2f".format(localAmount)}"
            } else {
                "${region.symbol} ${NumberFormat.getIntegerInstance(Locale.US).format(localAmount.toLong())}"
            }
        }

        /** Formats persisted minor units without converting through a major-unit Double. */
        fun formatMinor(amountMinor: Long?, region: CurrencyRegion = currentRegion): String {
            if (amountMinor == null) return "Amount unavailable"
            if (region == UGANDA) {
                return if (amountMinor % Money.MINOR_UNITS_PER_UNIT == 0L) {
                    "UGX " + NumberFormat.getIntegerInstance(Locale.US)
                        .format(amountMinor / Money.MINOR_UNITS_PER_UNIT)
                } else {
                    Money.formatUgx(amountMinor)
                }
            }
            // Approximate foreign-currency display only; this is never used for pricing or payment.
            return format(Money.toMajorUnits(amountMinor), region)
        }

        fun formatCompact(amountUgx: Double, region: CurrencyRegion = currentRegion): String {
            val wholeShillings = roundToWholeShillings(amountUgx)
            return if (wholeShillings >= 1000) {
                "${region.symbol} ${wholeShillings / 1000}k"
            } else {
                format(amountUgx, region)
            }
        }

        /**
         * R05-P2-03: whole shillings, so nothing fractional reaches the provider payload.
         *
         * Half-up, deliberately: `kotlin.math.round` rounds ties to even (2500.5 -> 2500) while the
         * Node side uses `Math.round` (2500.5 -> 2501). A one-shilling disagreement makes the
         * server reject the job as an `amount_mismatch`, so both sides must round the same way.
         */
        fun roundToWholeShillings(amountUgx: Double): Long = when {
            amountUgx.isNaN() || amountUgx.isInfinite() -> 0L
            amountUgx >= 0 -> kotlin.math.floor(amountUgx + 0.5).toLong()
            else -> kotlin.math.ceil(amountUgx - 0.5).toLong()
        }

        /** Display-only approximations FROM the stored UGX amount. Never used for arithmetic. */
        private val REGION_DISPLAY_RATES: Map<CurrencyRegion, Double> = mapOf(
            UGANDA to 1.0,
            KENYA to 0.035,
            TANZANIA to 0.68,
            RWANDA to 0.34,
            USA to 0.00027
        )
    }
}

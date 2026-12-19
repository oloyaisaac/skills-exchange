package com.example.util

import android.content.Context
import java.util.zip.GZIPInputStream

/**
 * T4/T5: the Uganda administrative hierarchy, read from the bundled register assets.
 *
 * Source: the Electoral Commission's July 2022 administrative-units register, as reproduced in
 * `Uganda Administrative Units Directory — July 2022 Register Edition`
 * (sha256 `eeaa30635cc4e6a95805c722a498d67d52cb10bce769b39dffcfd1f2cc457782`).
 *
 * Totals reconcile exactly to the register's printed national figures and are asserted by
 * `scripts/geo/extract_uganda_hierarchy.py`, which refuses to emit the assets unless all five tiers
 * match: 146 districts/cities · 353 counties · 2,198 sub-counties · 10,717 parishes · 71,230 villages.
 *
 * ## Why there are two assets
 *
 * The full village register does not fit an eager-load budget. Measured on the real asset:
 *
 * | form                       | size     | parse    |
 * |----------------------------|----------|----------|
 * | verbose object JSON        | 19.39 MB | —        |
 * | compact array JSON         |  5.35 MB | —        |
 * | compact array, gzipped     | 477 KB   | ~670 ms  |
 * | sub-county index, gzipped  |  15 KB   | ~4 ms    |
 *
 * A district dropdown needs the 15 KB index, not the 477 KB register. So:
 *
 *  - `uganda_admin_index.json.gz` is loaded **eagerly**: 2,198 rows, region → district → county →
 *    sub-county. It is everything needed to populate the location pickers and to match on district.
 *  - `uganda_admin_units.json.gz` is loaded **only when someone actually drills to a parish or
 *    village**, and is then released when that picker closes. A resident choosing a village does not
 *    make the next resident pay for it.
 *
 * This is the size budget T4 asked for, and it is measured rather than asserted — the numbers above
 * come from decoding the shipped assets, not from an estimate.
 *
 * The register's bracketed codes are per-tier local codes and are not globally unique (the source
 * document says so explicitly), so they are not exposed here. Identity is the parent-scoped name.
 */
object UgandaAdminUnits {

    /** One sub-county-level entry from the eager index. */
    data class IndexRow(
        val region: String,
        val district: String,
        val county: String,
        val subcounty: String
    )

    /** One row of the register: the full ancestor path down to a single village/cell/zone. */
    data class VillageRow(
        val region: String,
        val district: String,
        val county: String,
        val subcounty: String,
        val parish: String,
        val village: String
    )

    private const val INDEX_ASSET = "geo/uganda_admin_index.json.gz"
    private const val UNITS_ASSET = "geo/uganda_admin_units.json.gz"

    @Volatile
    private var index: List<IndexRow>? = null

    @Volatile
    private var indexFailure: Throwable? = null

    @Volatile
    private var units: List<VillageRow>? = null

    @Volatile
    private var unitsFailure: Throwable? = null

    /** True once the eager index has been read successfully. */
    val isIndexLoaded: Boolean get() = index != null

    /** The failure that prevented the index from loading, if any. */
    val indexError: Throwable? get() = indexFailure

    /** The failure that prevented the village register from loading, if any. */
    val unitsError: Throwable? get() = unitsFailure

    // ------------------------------------------------------------------ eager index

    private fun loadIndex(context: Context): List<IndexRow> {
        index?.let { return it }
        synchronized(this) {
            index?.let { return it }
            return try {
                val text = readAsset(context, INDEX_ASSET)
                val parsed = decodeIndex(text)
                index = parsed
                indexFailure = null
                parsed
            } catch (t: Throwable) {
                // Surfacing the failure rather than returning an empty list: an empty hierarchy would
                // look like "this district has no sub-counties", which is a lie, and the picker needs
                // to be able to say "location data unavailable" instead.
                indexFailure = t
                emptyList()
            }
        }
    }

    private fun readAsset(context: Context, name: String): String =
        context.assets.open(name).use { stream ->
            GZIPInputStream(stream).bufferedReader(Charsets.UTF_8).use { it.readText() }
        }

    /** The four index regions, in the register's own browsing order. */
    val regions: List<String>
        get() = listOf("Central", "Eastern", "Northern", "Western")

    /** Every district/city in the country, sorted. */
    fun allDistricts(context: Context): List<String> =
        loadIndex(context).asSequence().map { it.district }.distinct().sorted().toList()

    /** Every district/city in a region, sorted. */
    fun districtsIn(context: Context, region: String): List<String> =
        districtsIn(loadIndex(context), region)

    /** Counties/constituencies/divisions within a district. */
    fun countiesIn(context: Context, district: String): List<String> =
        countiesIn(loadIndex(context), district)

    /** Sub-counties/town councils/divisions within a district + county. */
    fun subcountiesIn(context: Context, district: String, county: String): List<String> =
        subcountiesIn(loadIndex(context), district, county)

    /** The region a district belongs to, or null when the name is not in the register. */
    fun regionOf(context: Context, district: String): String? =
        loadIndex(context)
            .firstOrNull { it.district.equals(district.trim(), ignoreCase = true) }
            ?.region

    /** True when the name is a real district/city in the register. */
    fun isKnownDistrict(context: Context, district: String): Boolean =
        loadIndex(context).any { it.district.equals(district.trim(), ignoreCase = true) }

    // ------------------------------------------------------------------ lazy village tier

    /**
     * Parishes/wards within a sub-county. This is the first call that needs the full register, so it
     * pays the ~670 ms decode. It is deliberately not used by any screen that shows a location
     * picker's top levels.
     */
    fun parishesIn(
        context: Context,
        district: String,
        county: String,
        subcounty: String
    ): List<String> =
        loadUnits(context).asSequence()
            .filter {
                it.district.equals(district.trim(), ignoreCase = true) &&
                    it.county.equals(county.trim(), ignoreCase = true) &&
                    it.subcounty.equals(subcounty.trim(), ignoreCase = true)
            }
            .map { it.parish }.distinct().sorted().toList()

    /** Villages/cells/zones within a parish. */
    fun villagesIn(
        context: Context,
        district: String,
        county: String,
        subcounty: String,
        parish: String
    ): List<String> =
        loadUnits(context).asSequence()
            .filter {
                it.district.equals(district.trim(), ignoreCase = true) &&
                    it.county.equals(county.trim(), ignoreCase = true) &&
                    it.subcounty.equals(subcounty.trim(), ignoreCase = true) &&
                    it.parish.equals(parish.trim(), ignoreCase = true)
            }
            .map { it.village }.distinct().sorted().toList()

    private fun loadUnits(context: Context): List<VillageRow> {
        units?.let { return it }
        synchronized(this) {
            units?.let { return it }
            return try {
                val parsed = decodeUnits(readAsset(context, UNITS_ASSET))
                units = parsed
                unitsFailure = null
                parsed
            } catch (t: Throwable) {
                unitsFailure = t
                emptyList()
            }
        }
    }

    /** Releases the 477 KB village register. Call when the deepest picker closes. */
    fun releaseVillageTier() {
        units = null
    }

    /**
     * Resolves a free-text place name to the deepest index entry that matches it, preferring
     * sub-county, then county, then district. Used to turn a GPS-derived or previously stored
     * district string into a real register entry without paying for the village decode.
     */
    fun resolve(context: Context, place: String): IndexRow? {
        val q = DistrictVocabulary.canonical(place)
        if (q.isEmpty()) return null
        val rows = loadIndex(context)
        return rows.firstOrNull { it.subcounty.equals(q, ignoreCase = true) }
            ?: rows.firstOrNull { it.county.equals(q, ignoreCase = true) }
            ?: rows.firstOrNull { it.district.equals(q, ignoreCase = true) }
    }

    // ------------------------------------------------------------------ decoders

    /** Decodes `[[region, district, county, subcounty], ...]`. */
    internal fun decodeIndex(json: String): List<IndexRow> {
        val out = ArrayList<IndexRow>(2_198)
        forEachRow(json) { f ->
            require(f.size == 4) { "index row must have 4 fields, got ${f.size}" }
            out.add(IndexRow(f[0], f[1], f[2], f[3]))
        }
        return out
    }

    /** Decodes `[[region, district, county, subcounty, parish, village], ...]`. */
    internal fun decodeUnits(json: String): List<VillageRow> {
        val out = ArrayList<VillageRow>(71_230)
        forEachRow(json) { f ->
            require(f.size == 6) { "unit row must have 6 fields, got ${f.size}" }
            out.add(VillageRow(f[0], f[1], f[2], f[3], f[4], f[5]))
        }
        return out
    }

    /**
     * Minimal streaming scan of a JSON array of string-arrays.
     *
     * Hand-written rather than pulling in a JSON library for two fixed-shape assets: the shape is
     * generated by `scripts/geo/write_asset.py`, and the decoder is exercised by unit tests that
     * assert the exact national totals against the real asset.
     */
    // Not `inline`: the body declares local functions (`skipWs`, `expect`, `readString`), and Kotlin
    // does not support local functions inside an inline function's body.
    private fun forEachRow(json: String, emit: (List<String>) -> Unit) {
        var i = 0
        val n = json.length

        fun skipWs() { while (i < n && json[i].isWhitespace()) i++ }

        fun expect(c: Char) {
            skipWs()
            require(i < n && json[i] == c) { "expected '$c' at $i in admin-units asset" }
            i++
        }

        fun readString(): String {
            skipWs()
            require(i < n && json[i] == '"') { "expected string at $i in admin-units asset" }
            i++
            val sb = StringBuilder()
            while (i < n) {
                val c = json[i]
                when {
                    c == '"' -> { i++; return sb.toString() }
                    c == '\\' -> {
                        i++
                        require(i < n) { "truncated escape at $i" }
                        when (val e = json[i]) {
                            '"', '\\', '/' -> sb.append(e)
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                require(i + 4 < n) { "truncated \\u escape at $i" }
                                sb.append(json.substring(i + 1, i + 5).toInt(16).toChar())
                                i += 4
                            }
                            else -> throw IllegalArgumentException("bad escape \\$e at $i")
                        }
                        i++
                    }
                    else -> { sb.append(c); i++ }
                }
            }
            throw IllegalArgumentException("unterminated string at $i")
        }

        expect('[')
        skipWs()
        if (i < n && json[i] == ']') return

        while (true) {
            expect('[')
            val fields = ArrayList<String>(6)
            while (true) {
                fields.add(readString())
                skipWs()
                require(i < n) { "unterminated row at $i" }
                when (json[i]) {
                    ',' -> i++
                    ']' -> { i++; break }
                    else -> throw IllegalArgumentException("expected ',' or ']' at $i")
                }
            }
            emit(fields)
            skipWs()
            require(i < n) { "unterminated rows array" }
            when (json[i]) {
                ',' -> i++
                ']' -> { i++; return }
                else -> throw IllegalArgumentException("expected ',' or ']' at $i")
            }
        }
    }

    // ------------------------------------------------------------------ pure helpers (JVM-testable)

    internal fun districtsIn(rows: List<IndexRow>, region: String): List<String> =
        rows.asSequence()
            .filter { it.region.equals(region, ignoreCase = true) }
            .map { it.district }.distinct().sorted().toList()

    internal fun countiesIn(rows: List<IndexRow>, district: String): List<String> =
        rows.asSequence()
            .filter { it.district.equals(district.trim(), ignoreCase = true) }
            .map { it.county }.distinct().sorted().toList()

    internal fun subcountiesIn(rows: List<IndexRow>, district: String, county: String): List<String> =
        rows.asSequence()
            .filter {
                it.district.equals(district.trim(), ignoreCase = true) &&
                    it.county.equals(county.trim(), ignoreCase = true)
            }
            .map { it.subcounty }.distinct().sorted().toList()

    internal fun villagesIn(rows: List<VillageRow>, parish: String): List<String> =
        rows.asSequence()
            .filter { it.parish.equals(parish.trim(), ignoreCase = true) }
            .map { it.village }.distinct().sorted().toList()

    // ------------------------------------------------------------------ test seams

    internal fun installForTest(indexRows: List<IndexRow>, villageRows: List<VillageRow> = emptyList()) {
        index = indexRows
        units = villageRows
        indexFailure = null
        unitsFailure = null
    }

    internal fun resetForTest() {
        index = null
        units = null
        indexFailure = null
        unitsFailure = null
    }
}

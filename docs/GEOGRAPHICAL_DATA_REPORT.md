# Geographical Data Report

**Task:** T1–T4 (source, extraction, dataset, size budget) — first half of the geography block
**Date:** 2026-11-24
**Status:** T1 **COMPLETE** · T2 **COMPLETE** · T3 **COMPLETE (with a recorded blocker)** · T4 **COMPLETE**
**Companion:** `docs/GEOGRAPHICAL_INTEGRATION_REPORT.md` (T5, the app-side integration)

---

## 1. Source

| Field | Value |
|---|---|
| Document | `Uganda Administrative Units Directory — July 2022 Register Edition.pdf` |
| Location | Google Drive folder `Skills Exchange ` (trailing space), id `1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF` |
| File id | `1ulxDG1k2IKyDbK8EaImBiOuzRoLP4tBx` |
| Size | 1,600,630 bytes |
| SHA-256 | `eeaa30635cc4e6a95805c722a498d67d52cb10bce769b39dffcfd1f2cc457782` |
| Pages | 518 |
| Producer | ReportLab (real text layer, not a scan) |
| Stated register | Uganda Electoral Commission, *Administrative Units in Uganda*, generated 19 July 2022 |

**The source is a dated snapshot, not a live gazetteer.** The document says so itself, and this
report repeats it: village names and boundaries can change after July 2022. Anything requiring
legal or current administrative status must be confirmed with the Electoral Commission, UBOS or the
relevant district local government.

## 2. Extraction method

Script: `scripts/geo/extract_uganda_hierarchy.py`. Regenerate with `scripts/geo/build_asset.sh`.

The PDF's text layer is highly regular, which was verified before any parsing was written. Counting
the structural markers across body pages 8–517 gives:

| Marker | Count | Matches register total |
|---|---|---|
| `TOP-LEVEL AREA CODE` headings | 146 | ✅ 146 |
| County-level records (codes `[001]`–`[353]`) | 353 | ✅ 353 |
| `LOCAL UNIT ` lines | 2,198 | ✅ 2,198 |
| `PARISH / WARD [` lines | 10,717 | ✅ 10,717 |
| `VILLAGE / CELL / ZONE:` lines | 10,717 | ✅ 10,717 |

The county count deserves a note. A naive regex for `COUNTY|CONSTITUENCY|DIVISION` returns only
**322**, because 31 records are **Municipalities** (`NJERU MUNICIPALITY [172]`,
`SHEEMA MUNICIPALITY [294]`, …). Keying on the *bracketed code* instead of the type word returns
exactly **353**, with **no duplicates and no gaps** across 001–353. The code is therefore treated as
the authoritative identifier.

### Three defects found and fixed during extraction

Everything below was found by checking against the register's own per-district subtotals rather than
by eyeballing the output.

1. **Operator-precedence bug swallowed parish headers.** A continuation test written as
   `A and B or C` bound as `(A and B) or C`, so a parish line whose previous village list happened to
   end in `·` was appended to that list. This lost **1,545 villages** and **296 sub-counties**.
2. **District names were absorbed into village lists.** The district-name line precedes each
   `TOP-LEVEL AREA CODE` heading and carries no marker, so an over-eager continuation rule ate it and
   the *previous parish* became the "district". This produced 179 districts and 146 phantom entries
   such as `Acumu Ward Parish / Ward [56]`. Fixed by **lookahead**: a non-structural line is a
   district name if and only if the next line is a `TOP-LEVEL AREA CODE` heading — true for
   **146/146**.
3. **Back matter entered the data.** The final page is a "Sources & method" appendix. The last
   village list ran into that prose, and a middle dot in a sentence became a phantom village
   (`RUSHOROZA III Sources & method …`). Bounding the body at page 517 fixed the last **+1**.

After all three fixes the reconciliation is **exact**, and per-region village counts match the
document's own table: Central 10,986 · Eastern 22,537 · Northern 19,423 · Western 18,284.

### Worked example

The document's own example of how to read the hierarchy:

> NORTHERN REGION → APAC → MARUZI COUNTY → AKOKORO → AKOKORO parish → ABALOKWERI village

The extractor produces exactly:

```
Northern → Apac → Maruzi County → Akokoro → Akokoro → Abalokweri
```

## 3. Reconciliation result

| Tier | Expected | Parsed | |
|---|---|---|---|
| District / city | 146 | 146 | ✅ |
| County / constituency / division / municipality | 353 | 353 | ✅ |
| Sub-county / town council / division | 2,198 | 2,198 | ✅ |
| Parish / ward | 10,717 | 10,717 | ✅ |
| Village / cell / zone | 71,230 | 71,230 | ✅ |

The build refuses to emit an asset unless every row above matches, so a drifting source or a broken
parser cannot ship silently.

## 4. Blocker: the companion CSV does not exist

The PDF states that local codes live in **a companion CSV with a `full_code` column** giving a
complete parent-to-child code path, and warns that **bare codes repeat** across Uganda.

**That CSV is not in Drive.** Searches run:

- `name contains 'Uganda' or name contains 'administrative' or name contains 'Admin'` → 9 results, none a CSV of this kind
- children of folder `1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF` → 26 items: 5 screenshots, 20 JPEGs, 1 PDF, no CSV
- `mimeType='application/pdf'` and `mimeType='text/csv'` sweeps → nothing

**Decision (recorded in `DECISIONS`):** do **not** invent official codes. Instead derive a
deterministic composite key from the full ancestor path —
`region/district/county/subcounty/parish/village`, slugified and ASCII-folded. This is documented
in the asset and in the JSON as **derived, not official**.

**Uniqueness proof:** zero collisions across all 71,230 village rows (the build collapses duplicates
and reports the count; it is 0).

## 5. Dataset and size budget (T4)

The naive representation is indefensible on the target hardware.

| Form | Size | Verdict |
|---|---|---|
| Verbose objects (all fields + codes) | 19.39 MB | rejected |
| Compact array form | 5.35 MB | rejected as an eager APK asset |
| Compact array, gzipped (level 9) | **477 KB** | shipped — the village tier |
| Sub-county index, gzipped | **15 KB** | shipped — the eager tier |

**Two-tier loading**, because a district dropdown does not need 71,230 rows:

| Asset | Rows | Size | Decode |
|---|---|---|---|
| `uganda_admin_index.json.gz` | 2,198 | 15 KB | **13 ms** |
| `uganda_admin_units.json.gz` | 71,230 | 477 KB | **610 ms** |

The index eagerly supplies region → district → county → sub-county, which is everything the location
pickers and district matching need. The village register is decoded only when a resident actually
drills down to a parish or village, and `releaseVillageTier()` drops it afterwards.

A sub-county belongs to exactly one county in the register, so the index needs 2,198 rows and not
2,697 — verified, not assumed.

Timings are measured by decoding the shipped assets (JVM-equivalent harness, Python port of the
Kotlin decoder with identical control flow). **They are not device measurements** — no device or
emulator is available in this environment, and T49's on-device budget work remains open.

## 6. What the app had before this work

Worth stating plainly, because it explains the user-visible bug:

- `util/DistrictVocabulary.kt` contained **no district names at all** — 36 lines that only rejected
  placeholder strings such as `"current location"`.
- The district lists were **hardcoded, duplicated four times, and mutually inconsistent**:
  - `TopHeaderBar.kt:56` — six **invented American neighbourhoods**: "Sunnyside District",
    "Maplewood East", "Oakridge Heights", "Riverdale North", "Downtown Core", "Greenfield South"
  - `AuthModal.kt` — default district `"Sunnyside"`, plus a ten-name list headed by it
  - `OnboardingScreen.kt` — another list led by `"Sunnyside"`
  - `AccountComplianceDialog.kt:552` — eight names
  - `GpsLocationBanner.kt` — a 17-name list mixing real districts, invented ones and sub-county
    names
- **No parish, village, sub-county or county data existed anywhere in the app.**

So the product could not offer a real Ugandan location picker, and in several places it offered
places that do not exist in Uganda.

## 7. Reproducing

```bash
# 1. place the source PDF (see §1) at:
#    google_drive/Uganda Administrative Units Directory — July 2022 Register Edition.pdf
# 2. install the parser in a venv
python3 -m venv .venv && .venv/bin/pip install pypdf
# 3. regenerate both assets (fails loudly unless every tier reconciles)
bash scripts/geo/build_asset.sh
```

The output is byte-stable for an unchanged source: gzip is written with `mtime=0`, so the shipped
asset hashes to
`05ccdc15ff9260fea0a6a045dc8115ec4d109367c89e8aaaea9b31d3db2cd688`.

## 8. Evidence summary

| Claim | How it was checked |
|---|---|
| 5 tiers reconcile exactly | Parser refuses to write otherwise; printed counts |
| Per-region counts correct | Compared to the document's own region table |
| Worked example correct | Queried the parsed rows |
| Derived key is unique | Duplicate counter = 0 over 71,230 rows |
| Asset size | `ls -l` on the shipped file |
| Decode works on the real asset | Port of the Kotlin decoder over the shipped `.gz` |
| Both asset layers load | 2,198 and 71,230 rows respectively |

**Not verified:** on-device decode time (no device), and the village picker's real-world latency
under a slow disk. Those belong to T49/T50 and are not claimed here.

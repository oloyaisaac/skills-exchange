#!/usr/bin/env python3
"""
Extract the Uganda administrative hierarchy from the Electoral Commission
July 2022 register (PDF) into a structured JSON dataset.

Source document:
  "Uganda Administrative Units Directory — July 2022 Register Edition.pdf"
  sha256 eeaa30635cc4e6a95805c722a498d67d52cb10bce769b39dffcfd1f2cc457782
  Source register: Uganda Electoral Commission, Administrative Units in Uganda,
  generated 19 July 2022.

Tiers, in order: region > district > county > subcounty > parish > village

Structural regularity verified against the source text layer:
  146  "TOP-LEVEL AREA CODE" headings
  353  county/constituency/division records, codes 001..353, no gaps, no duplicates
  2198 "LOCAL UNIT " lines
  10717 "PARISH / WARD [" lines
  10717 "VILLAGE / CELL / ZONE:" lines  (each wraps onto continuation lines)

The PDF's bracketed codes are per-tier local codes and are NOT globally unique
(the document warns about exactly this). We keep the printed code for provenance
and derive a stable composite slug path for identity.
"""

import json
import re
import sys
import unicodedata
from collections import Counter, OrderedDict

PDF = "google_drive/Uganda Administrative Units Directory — July 2022 Register Edition.pdf"
OUT_JSON = "app/src/main/assets/geo/uganda_admin_units.json"
OUT_STATS = "/tmp/geo/parse_stats.json"

# Published totals from the source register (page 2 of the document).
EXPECTED = {
    "district": 146,
    "county": 353,
    "subcounty": 2198,
    "parish": 10717,
    "village": 71230,
}

REGION_NAMES = ("Central", "Eastern", "Northern", "Western")

RE_VILLAGE = re.compile(r"^VILLAGE\s*/\s*CELL\s*/\s*ZONE:\s*(.*)$")
RE_PARISH = re.compile(r"^(.*?)\s+PARISH\s*/\s*WARD\s*\[(\d+)\]\s*$")
RE_LOCAL = re.compile(r"^LOCAL UNIT\s+(.*?)\s*\[(\d+)\]\s*$")
RE_CODE = re.compile(r"^(.*?)\s*\[(\d+)\]\s*$")
RE_DISTRICT_HDR = re.compile(r"^TOP-LEVEL AREA CODE\s+(\d+)")
RE_REGION_HDR = re.compile(r"^(CENTRAL|EASTERN|NORTHERN|WESTERN)\s+REGION\s*$")
RE_SECTION_HDR = re.compile(r"^COUNTY\s*/\s*CONSTITUENCY\s*/\s*DIVISION\s+LEVEL\s*$")
RE_BODY_START = re.compile(r"^(CENTRAL|EASTERN|NORTHERN|WESTERN)\s+REGION\s*$")

# Front matter is pages 1-7 (cover, at-a-glance, scope, contents).
FIRST_BODY_PAGE = 8
# The final page is the "Sources & method" appendix, which is prose rather than
# data and contains middle dots that would otherwise be read as village names.
LAST_BODY_PAGE = 517


def slug(text):
    """Stable ASCII slug: NFKD, strip combining marks, collapse non-alnum to '-'."""
    t = unicodedata.normalize("NFKD", text)
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = t.lower()
    t = re.sub(r"[^a-z0-9]+", "-", t)
    return t.strip("-")


def clean(name):
    """Normalise a printed name without changing its meaning."""
    n = re.sub(r"\s+", " ", name).strip()
    n = n.replace("COUNTYSOUTH", "COUNTY SOUTH")
    n = re.sub(r"^BUSHENYI\s+-ISHAKA", "BUSHENYI-ISHAKA", n)
    n = n.replace(" -ISHAKA", "-ISHAKA")
    return n


def titlecase(name):
    """Title-case a printed ALL-CAPS name, preserving common particles."""
    words = []
    for w in name.split():
        lw = w.lower()
        if lw in ("of", "and", "de", "la"):
            words.append(lw)
        elif w.isupper() and len(w) <= 3 and "-" not in w and w not in ("I", "II", "III", "IV"):
            words.append(w)  # keep roman numerals / initials
        else:
            words.append(w.capitalize())
    out = " ".join(words)
    return out[:1].upper() + out[1:] if out else out


def is_noise(s):
    if not s:
        return True
    if "EC REGISTER" in s or "UGANDA  /  ADMINISTRATIVE UNITS DIRECTORY" in s:
        return True
    if re.match(r"^\d{3}$", s):
        return True
    if s.startswith("District/City  \u203a") or s.startswith("District/City  >"):
        return True
    return False


def main():
    from pypdf import PdfReader

    reader = PdfReader(PDF)
    pages = []
    for page_no, page in enumerate(reader.pages, start=1):
        pages.append((page_no, page.extract_text() or ""))

    # ---- pass 1: flatten body pages into a single list of (page, line)
    flat = []
    for page_no, text in pages:
        if page_no < FIRST_BODY_PAGE or page_no > LAST_BODY_PAGE:
            continue
        for raw in text.split("\n"):
            s = raw.strip()
            if is_noise(s):
                continue
            flat.append((page_no, s))

    # ---- pass 2: tokenise.
    #
    # Village lists wrap. The wrap is usually marked by a trailing middle dot,
    # but about a third of wrapped lines carry no marker, so "no trailing dot"
    # cannot mean "list finished". The one thing that reliably ends a list is
    # the next structural record. The district-name line is the single
    # non-structural line that must never be absorbed into the list, and it is
    # uniquely identifiable by lookahead: it is always immediately followed by
    # a TOP-LEVEL AREA CODE heading (verified 146/146).
    tokens = []     # (kind, payload, page)
    pending = None  # (page, [chunks])

    def next_is_district_header(i):
        return i + 1 < len(flat) and RE_DISTRICT_HDR.match(flat[i + 1][1]) is not None

    def flush():
        nonlocal pending
        if pending is not None:
            tokens.append(("village", " ".join(pending[1]), pending[0]))
            pending = None

    for i, (page_no, s) in enumerate(flat):

        # --- structural records always flush an open list first
        mr = RE_REGION_HDR.match(s)
        if mr:
            flush()
            tokens.append(("region", mr.group(1).title(), page_no))
            continue

        md = RE_DISTRICT_HDR.match(s)
        if md:
            flush()
            tokens.append(("district_header", int(md.group(1)), page_no))
            continue

        if RE_SECTION_HDR.match(s):
            flush()
            continue

        ml = RE_LOCAL.match(s)
        if ml:
            flush()
            tokens.append(("local", (clean(ml.group(1)), int(ml.group(2))), page_no))
            continue

        mp = RE_PARISH.match(s)
        if mp:
            flush()
            tokens.append(("parish", (clean(mp.group(1)), int(mp.group(2))), page_no))
            continue

        mc = RE_CODE.match(s)
        if mc and 1 <= int(mc.group(2)) <= 353:
            flush()
            tokens.append(("county", (clean(mc.group(1)), int(mc.group(2))), page_no))
            continue

        # --- district name: the line immediately before a TOP-LEVEL heading
        if next_is_district_header(i):
            flush()
            tokens.append(("district_name", s, page_no))
            continue

        # --- a village line opens a new list
        m = RE_VILLAGE.match(s)
        if m:
            flush()
            pending = (page_no, [m.group(1)])
            continue

        # --- otherwise this is a wrapped continuation of the open list
        if pending is not None:
            pending[1].append(s)
            continue

        # stray non-structural line outside any list
        tokens.append(("stray", s, page_no))

    flush()

    # ---- pass 2: walk the token stream
    records = []
    stats = Counter()
    anomalies = []
    region = district = county = subcounty = parish = None
    district_code = county_code = subcounty_code = parish_code = None

    pending_district_name = None

    for kind, payload, page in tokens:
        stats[kind] += 1
        if kind == "region":
            region = payload
            district = county = subcounty = parish = None
            district_code = county_code = subcounty_code = parish_code = None
        elif kind == "district_name":
            pending_district_name = payload
            county = subcounty = parish = None
            county_code = subcounty_code = parish_code = None
        elif kind == "district_header":
            district = titlecase(pending_district_name) if pending_district_name else None
            district_code = payload
            pending_district_name = None
            county = subcounty = parish = None
            county_code = subcounty_code = parish_code = None
        elif kind == "county":
            name, code = payload
            county = titlecase(name)
            county_code = code
            subcounty = parish = None
            subcounty_code = parish_code = None
        elif kind == "local":
            name, code = payload
            subcounty = titlecase(name)
            subcounty_code = code
            parish = None
            parish_code = None
        elif kind == "parish":
            name, code = payload
            parish = titlecase(name)
            parish_code = code
        elif kind == "village":
            if None in (region, district, county, subcounty, parish):
                anomalies.append(("orphan-village", page, district, county, subcounty, parish, payload[:60]))
                continue
            names = [clean(n) for n in payload.split("\u00b7")]
            for nm in names:
                nm = titlecase(nm) if nm.isupper() else nm
                nm = nm.strip()
                if not nm:
                    continue
                path = "/".join(
                    slug(x) for x in (region, district, county, subcounty, parish, nm)
                )
                records.append(
                    OrderedDict(
                        region=region,
                        district=district,
                        districtCode=district_code,
                        county=county,
                        countyCode=county_code,
                        subcounty=subcounty,
                        subcountyCode=subcounty_code,
                        parish=parish,
                        parishCode=parish_code,
                        village=nm,
                        fullPath=path,
                    )
                )
                stats["village_rows"] += 1

    # ---- integrity
    unique = OrderedDict()
    dupe_count = 0
    for r in records:
        if r["fullPath"] in unique:
            dupe_count += 1
            continue
        unique[r["fullPath"]] = r
    records = list(unique.values())

    districts = {(r["region"], r["district"]) for r in records}
    counties = {(r["region"], r["district"], r["county"]) for r in records}
    subcounties = {(r["region"], r["district"], r["county"], r["subcounty"]) for r in records}
    parishes = {(r["region"], r["district"], r["county"], r["subcounty"], r["parish"]) for r in records}
    per_region = Counter(r["region"] for r in records)

    counts = {
        "district": len(districts),
        "county": len(counties),
        "subcounty": len(subcounties),
        "parish": len(parishes),
        "village": len(records),
    }
    reconciles = all(counts[k] == EXPECTED[k] for k in EXPECTED)

    result = {
        "source": {
            "document": "Uganda Administrative Units Directory — July 2022 Register Edition",
            "sha256": "eeaa30635cc4e6a95805c722a498d67d52cb10bce769b39dffcfd1f2cc457782",
            "register": "Uganda Electoral Commission, Administrative Units in Uganda, generated 19 July 2022",
            "note": "Village names are a dated register snapshot, not a live gazetteer.",
            "derivedKeyWarning": (
                "Bracketed codes are per-tier local codes and are not globally unique. "
                "fullPath is a DERIVED composite slug, not an official code."
            ),
        },
        "counts": counts,
        "expected": EXPECTED,
        "perRegionVillages": dict(per_region),
        "reconciles": reconciles,
        "parseStats": dict(stats),
        "duplicatesCollapsed": dupe_count,
        "anomalies": anomalies[:40],
        "records": records,
    }
    with open(OUT_STATS, "w") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print("=== PARSE RESULT ===")
    for k in ("district", "county", "subcounty", "parish", "village"):
        ok = "OK" if counts[k] == EXPECTED[k] else "MISMATCH"
        print(f"  {k:10s} got={counts[k]:6d}  expected={EXPECTED[k]:6d}  {ok}")
    print(f"  token counts: {dict(stats)}")
    print(f"  duplicates collapsed: {dupe_count}")
    print(f"  per-region villages: {dict(per_region)}")
    print(f"  reconciles: {reconciles}")
    return 0 if reconciles else 1


if __name__ == "__main__":
    sys.exit(main())

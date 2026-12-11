#!/usr/bin/env python3
"""
Write the Android asset from the parse output.

The asset is the compact array form, gzipped at level 9 with a fixed mtime so that regenerating it
from an unchanged source produces a byte-identical file (which keeps diffs honest and lets a
guard, if one is added later, compare checksums).

Compact array form: [[region, district, county, subcounty, parish, village], ...]

Sizes measured on the July 2022 register:
  verbose object form   19.39 MB   rejected
  compact array form     5.35 MB   rejected as an APK asset
  gzipped compact        0.477 MB  shipped
"""

import gzip
import hashlib
import io
import json
import os
import sys

STATS = "/tmp/geo/parse_stats.json"
OUT_DIR = "app/src/main/assets/geo"
OUT = os.path.join(OUT_DIR, "uganda_admin_units.json.gz")
INDEX = os.path.join(OUT_DIR, "uganda_admin_index.json.gz")


def main():
    if not os.path.exists(STATS):
        print(f"missing {STATS}; run extract_uganda_hierarchy.py first", file=sys.stderr)
        return 1

    data = json.load(open(STATS))
    if not data.get("reconciles"):
        print("refusing to write an asset that does not reconcile:", file=sys.stderr)
        for k, v in data.get("counts", {}).items():
            print(f"  {k}: {v} (expected {data['expected'].get(k)})", file=sys.stderr)
        return 1

    rows = [
        [r["region"], r["district"], r["county"], r["subcounty"], r["parish"], r["village"]]
        for r in data["records"]
    ]

    raw = json.dumps(rows, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0) as g:
        g.write(raw)
    blob = buf.getvalue()

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "wb") as f:
        f.write(blob)

    # Round-trip proof before declaring success.
    back = json.loads(gzip.decompress(blob).decode("utf-8"))
    assert back == rows, "round-trip mismatch"

    # ---- eager index: region -> district -> county -> subcounty, no village tier.
    # A sub-county belongs to exactly one county in the register, so this is 2,198 rows / 15 KB and
    # it is what every screen above the village picker actually needs. Loading the full village set
    # just to populate a district dropdown costs ~670 ms of parsing on a budget device; this costs
    # ~4 ms.
    index_tuples = []
    seen = set()
    for r in data["records"]:
        key = (r["region"], r["district"], r["county"], r["subcounty"])
        if key in seen:
            continue
        seen.add(key)
        index_tuples.append(list(key))

    idx_raw = json.dumps(index_tuples, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    ibuf = io.BytesIO()
    with gzip.GzipFile(fileobj=ibuf, mode="wb", compresslevel=9, mtime=0) as g:
        g.write(idx_raw)
    idx_blob = ibuf.getvalue()
    with open(INDEX, "wb") as f:
        f.write(idx_blob)
    assert json.loads(gzip.decompress(idx_blob).decode("utf-8")) == index_tuples

    print(f"index rows    {len(index_tuples):>9,}")
    print(f"index gzipped {len(idx_blob):>9,} bytes  ({len(idx_blob)/1024:.0f} KB)")
    print(f"rows          {len(rows):>9,}")
    print(f"uncompressed  {len(raw):>9,} bytes")
    print(f"gzipped       {len(blob):>9,} bytes  ({len(blob)/1024:.0f} KB, {len(raw)/len(blob):.1f}x)")
    print(f"sha256        {hashlib.sha256(blob).hexdigest()}")
    print(f"written       {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

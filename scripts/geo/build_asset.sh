#!/usr/bin/env bash
# Regenerate app/src/main/assets/geo/uganda_admin_units.json.gz from the source register PDF.
#
# The extraction refuses to write the asset unless all five tiers reconcile to the county's
# printed national totals, so a drifting source or a broken parser cannot silently ship.
#
# Requirements: python3 with `pypdf` (the repository's .venv is used if it exists).
# The source PDF is not committed; obtain it from the Skills Exchange Drive folder
# (id 1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF) and place it at the path below.
set -euo pipefail

cd "$(dirname "$0")/../.."

PY=".venv/bin/python"
[ -x "$PY" ] || PY="python3"

PDF="google_drive/Uganda Administrative Units Directory — July 2022 Register Edition.pdf"

if [ ! -f "$PDF" ]; then
  echo "missing source PDF: $PDF" >&2
  echo "see the header of this script for where to obtain it" >&2
  exit 1
fi

echo "== extracting hierarchy =="
"$PY" scripts/geo/extract_uganda_hierarchy.py

echo "== writing gzipped asset =="
"$PY" "$(dirname "$0")/write_asset.py"

echo "== done =="
ls -l app/src/main/assets/geo/

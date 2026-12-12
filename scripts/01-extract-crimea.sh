#!/usr/bin/env bash
#
# Extract Crimea from the Ukraine OSM extract.
#
# Requirements:
#   - osmium-tool (https://osmcode.org/osmium-tool/)
#   - curl
#
# The Crimea polygon is not downloaded automatically: provide a .poly file
# (BBBike custom extract or an OSM relation export) via CRIMEA_POLY.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-"$ROOT_DIR/data"}"
mkdir -p "$DATA_DIR"

UKRAINE_PBF="$DATA_DIR/ukraine-latest.osm.pbf"
CRIMEA_PBF="$DATA_DIR/crimea.osm.pbf"
CRIMEA_POLY="${CRIMEA_POLY:-"$DATA_DIR/crimea.poly"}"

if ! command -v osmium >/dev/null 2>&1; then
  echo "osmium not found. Install: https://osmcode.org/osmium-tool/" >&2
  exit 1
fi

if [[ ! -f "$UKRAINE_PBF" ]]; then
  echo "Downloading Ukraine extract (large file)..."
  curl -L --fail --progress-bar -o "$UKRAINE_PBF" \
    "https://download.geofabrik.de/europe/ukraine-latest.osm.pbf"
fi

if [[ ! -f "$CRIMEA_POLY" ]]; then
  echo "Crimea polygon not found: $CRIMEA_POLY" >&2
  echo "Provide a .poly file or set CRIMEA_POLY=/path/to/crimea.poly" >&2
  exit 1
fi

osmium extract \
  --polygon "$CRIMEA_POLY" \
  --output "$CRIMEA_PBF" \
  --overwrite \
  "$UKRAINE_PBF"

echo "Created: $CRIMEA_PBF"

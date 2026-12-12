#!/usr/bin/env bash
#
# Extract points of interest and import them into PostGIS.
#
# Requirements:
#   - osmium-tool
#   - GDAL (ogr2ogr)
#   - running PostGIS (see infra/docker-compose.yml)
#
# The exact tag set will evolve; this is the v0.1 starting point.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-"$ROOT_DIR/data"}"

PBF="$DATA_DIR/crimea.osm.pbf"
POIS_PBF="$DATA_DIR/pois.osm.pbf"

PG_DSN="${PG_DSN:-"PG:host=localhost port=5432 user=routegen password=routegen dbname=routegen"}"

if [[ ! -f "$PBF" ]]; then
  echo "Missing $PBF. Run scripts/01-extract-crimea.sh first." >&2
  exit 1
fi

echo "Filtering POI tags..."
osmium tags-filter "$PBF" -o "$POIS_PBF" --overwrite \
  w/tourism=viewpoint,attraction \
  n/amenity=cafe,restaurant \
  n/historic \
  w/natural=water \
  w/leisure=park \
  w/bridge \
  w/tunnel

echo "Importing into PostGIS..."
ogr2ogr \
  -f PostgreSQL "$PG_DSN" \
  "$POIS_PBF" points lines \
  -nln osm_pois \
  -append

echo "Done: osm_pois"

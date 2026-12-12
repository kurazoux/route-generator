#!/usr/bin/env bash
#
# Build vector tiles for the Crimea extract with Planetiler.
#
# Requirements:
#   - Java 17+
#   - planetiler.jar (https://github.com/onthegomap/planetiler/releases)

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-"$ROOT_DIR/data"}"
PLANETILER_JAR="${PLANETILER_JAR:-"$ROOT_DIR/tools/planetiler.jar"}"

PBF="$DATA_DIR/crimea.osm.pbf"
TILES_DIR="$DATA_DIR/tiles"
PMTILES="$TILES_DIR/crimea.pmtiles"

if ! command -v java >/dev/null 2>&1; then
  echo "java not found. Install Java 17+." >&2
  exit 1
fi

if [[ ! -f "$PLANETILER_JAR" ]]; then
  echo "Planetiler jar not found: $PLANETILER_JAR" >&2
  echo "Download it and set PLANETILER_JAR=/path/to/planetiler.jar" >&2
  exit 1
fi

if [[ ! -f "$PBF" ]]; then
  echo "Missing $PBF. Run scripts/01-extract-crimea.sh first." >&2
  exit 1
fi

mkdir -p "$TILES_DIR"

echo "Building PMTiles..."
java -Xmx4g -jar "$PLANETILER_JAR" \
  --osm-path="$PBF" \
  --output="$PMTILES" \
  --force

echo "Created: $PMTILES"

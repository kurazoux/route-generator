#!/usr/bin/env bash
#
# Build a BRouter routing graph from the Crimea extract.
#
# BRouter CLI flags differ between versions. The commands below match the
# classic 1.x CLI; if they fail, run `java -jar brouter.jar` and adapt.
#
# Requirements:
#   - Java 17+
#   - brouter.jar (https://github.com/abrensch/brouter/releases)

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-"$ROOT_DIR/data"}"
BROUTER_JAR="${BROUTER_JAR:-"$ROOT_DIR/tools/brouter.jar"}"

PBF="$DATA_DIR/crimea.osm.pbf"
SEGMENTS_DIR="$DATA_DIR/segments"
RD5="$DATA_DIR/crimea.rd5"

if ! command -v java >/dev/null 2>&1; then
  echo "java not found. Install Java 17+." >&2
  exit 1
fi

if [[ ! -f "$BROUTER_JAR" ]]; then
  echo "BRouter jar not found: $BROUTER_JAR" >&2
  echo "Download it and set BROUTER_JAR=/path/to/brouter.jar" >&2
  exit 1
fi

if [[ ! -f "$PBF" ]]; then
  echo "Missing $PBF. Run scripts/01-extract-crimea.sh first." >&2
  exit 1
fi

mkdir -p "$SEGMENTS_DIR"

echo "Segmenting OSM data..."
java -jar "$BROUTER_JAR" "$PBF" "$SEGMENTS_DIR"

echo "Building RD5 graph..."
java -jar "$BROUTER_JAR" build "$SEGMENTS_DIR" "$RD5"

echo "Created: $RD5"

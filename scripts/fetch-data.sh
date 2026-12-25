#!/usr/bin/env bash
# Fetches OpenStreetMap extracts for central Lucknow into scripts/raw.
# Data (c) OpenStreetMap contributors, ODbL 1.0. Run: bash scripts/fetch-data.sh
set -u
cd "$(dirname "$0")/raw" || exit 1
mkdir -p .

MIRRORS=(
  "https://overpass-api.de/api/interpreter"
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
  "https://overpass.kumi.systems/api/interpreter"
  "https://overpass.private.coffee/api/interpreter"
)

fetch_query() {
  local out="$1" ql="$2"
  if [ -s "$out" ] && python3 -c "import json; d=json.load(open('$out')); assert 'elements' in d" 2>/dev/null; then
    echo "skip $out"; return 0
  fi
  for attempt in 0 1 2 3 4 5; do
    local m=${MIRRORS[$((attempt % ${#MIRRORS[@]}))]}
    echo "fetch $out via $m (try $attempt)"
    local code
    code=$(curl -s -m 190 -A "lucknow-game-builder/1.0" --data-urlencode "data@$ql" "$m" -o "$out.tmp" -w "%{http_code}")
    if [ "$code" = "200" ] && python3 -c "import json; d=json.load(open('$out.tmp')); assert 'elements' in d" 2>/dev/null; then
      mv "$out.tmp" "$out"; echo "  ok $(wc -c < "$out") bytes"; return 0
    fi
    echo "  failed (http $code)"
    sleep $((attempt * 5 + 3))
  done
  echo "FAILED $out"; return 1
}

fetch_query roads.json roads.ql || exit 1
fetch_query water.json water.ql || exit 1
fetch_query green.json green.ql || exit 1
fetch_query rail.json rail.ql || exit 1
bash ../fetch-buildings.sh || exit 1
echo "All raw data ready."

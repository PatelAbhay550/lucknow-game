#!/usr/bin/env bash
# Fetch OSM building footprints for central Lucknow in tiles, with retries.
# Usage: bash scripts/fetch-buildings.sh
set -u
cd "$(dirname "$0")/raw" || exit 1
MIRRORS=(
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
  "https://overpass-api.de/api/interpreter"
  "https://overpass.kumi.systems/api/interpreter"
  "https://overpass.private.coffee/api/interpreter"
)
ROWS=(26.823 26.8555 26.888)
COLS=(80.875 80.93 80.985)
for r in 0 1; do
  for c in 0 1; do
    s=${ROWS[$r]}; n=${ROWS[$((r+1))]}; w=${COLS[$c]}; e=${COLS[$((c+1))]}
    out="bld_${r}_${c}.json"
    if [ -s "$out" ] && python3 -c "import json,sys; d=json.load(open('$out')); sys.exit(0 if 'elements' in d and len(d['elements'])>0 else 1)" 2>/dev/null; then
      echo "skip $out"; continue
    fi
    q="[out:json][timeout:170];way[\"building\"]($s,$w,$n,$e);out geom;"
    ok=0
    for attempt in 0 1 2 3 4; do
      m=${MIRRORS[$((attempt % ${#MIRRORS[@]}))]}
      echo "tile $out try $attempt $m"
      code=$(curl -s -m 180 -A "lucknow-game-builder/1.0" --data-urlencode "data=$q" "$m" -o "$out.tmp" -w "%{http_code}")
      echo "  http $code size $(wc -c < "$out.tmp")"
      if [ "$code" = "200" ] && python3 -c "import json; d=json.load(open('$out.tmp')); assert 'elements' in d" 2>/dev/null; then
        mv "$out.tmp" "$out"; ok=1; break
      fi
      sleep $((attempt * 4 + 2))
    done
    [ "$ok" = "1" ] || echo "FAILED $out"
  done
done
echo DONE

#!/bin/sh
# Whole games, four at a time: tools/batch.sh <worlds> <path> <ways> [days]   (one JSON line a game)
cd "$(dirname "$0")/.."
for p in 0 1 2 3; do node tools/play.mjs "$1" "$2" "$3" $p/4 "${4:-45}" > /tmp/batch.$2.$3.$p & done
wait; cat /tmp/batch.$2.$3.0 /tmp/batch.$2.$3.1 /tmp/batch.$2.$3.2 /tmp/batch.$2.$3.3

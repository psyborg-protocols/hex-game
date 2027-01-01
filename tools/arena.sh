#!/bin/sh
# Every loadout, four at a time: tools/arena.sh [fights] [think|swing]
cd "$(dirname "$0")/.."
for p in 0 1 2 3; do node tools/arena.mjs "${1:-40}" $p/4 "${2:-think}" > /tmp/arena.$p & done
wait; cat /tmp/arena.0 /tmp/arena.1 /tmp/arena.2 /tmp/arena.3

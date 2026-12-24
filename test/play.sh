#!/usr/bin/env bash
# Plays every game in Electron, five at a time: more than that overloads the PC and causes false failures.
# usage: bash test/play.sh <output folder>
cd "$(dirname "$0")/.." && mkdir -p "$1"
for e in globe-check outline-sheet; do node_modules/.bin/esbuild test/$e.entry.js --bundle --loader:.bin=binary --define:VERSION='"test"' --format=iife --outfile=dist/$e.js --log-level=error; done
printf '%s\n' ${MODES:-capitals names map pin hop alphabet heat currency language who duel sort headcount inverse shape ring party settings fx topics update phone challenge flags silhouette rush reverse globe outlines} |
  xargs -P 5 -I{} sh -c 'node_modules/electron/dist/electron.exe test/smoke.cjs {} "$0" > "$0/{}.log" 2>&1; grep -hE "PASS|FAIL" "$0/{}.log"' "$1"

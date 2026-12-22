#!/bin/bash
set -e
export MEDIA_BENCH=1 SHARE_TEST=compat SHARE_PORT=38632
node "${SERVER:-scripts/dev.mjs}" --port "$SHARE_PORT" > /dev/null &
child=$!
trap 'kill "$child" 2>/dev/null || true' EXIT
node scripts/check-layout.cjs

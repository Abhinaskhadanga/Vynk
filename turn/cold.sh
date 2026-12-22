#!/usr/bin/env bash
# Only on isolated loopback. Never install the test config.
set -euo pipefail
cd "$(dirname "$0")"
d=$(mktemp -d)
trap 'if [[ -n ${pid:-} ]]; then kill "$pid" || true; fi; if [[ -n ${peer:-} ]];then kill "$peer" || true;fi; rm -rf "$d"' EXIT
openssl req -newkey rsa:2048 -nodes -x509 -subj '/CN=localhost' -days 1 -keyout "$d/key" -out "$d/cert" 2>/dev/null
secret=$(openssl rand -hex 32)
sed -e "s/@HOST@/localhost/g;s/@LOCAL@/127.0.0.1/g;s/@SECRET@/$secret/g" -e '/^external-ip=/d;/^denied-peer-ip=127/d' -e "s|^cert=.*|cert=$d/cert|;s|^pkey=.*|pkey=$d/key|" turnserver.conf.in >"$d/local.conf"
turnserver -c "$d/local.conf" --pidfile="$d/pid" --userdb="$d/test.db" --allow-loopback-peers --relay-threads=1 >"$d/log" 2>&1 &
pid=$!
cd ..
QA_TURN_SECRET="$secret" CALL_QA=1 PORT=3286 node scripts/dev.mjs &
peer=$!
sleep 1
PROBE=1 node scripts/qa/cold.cjs

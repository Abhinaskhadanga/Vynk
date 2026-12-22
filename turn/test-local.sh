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
pair=(-y)
if [[ ${ECHO_TEST:-0} == 1 ]];then
 turnutils_peer -L 127.0.0.3 >"$d/peer" 2>&1 &
 peer=$!
 pair=(-e 127.0.0.3)
fi
sleep 1
kill -0 "$pid"
for mode in udp tcp tls;do
 read -r user password < <(cd ..; TEST_SECRET="$secret" node turn/credentials-test.mjs)
 opts=()
 case "$mode" in tcp) opts=(-t);;tls) opts=(-t -S -p 5349);;esac
 timeout 22 turnutils_uclient -L 127.0.0.2 -c "${pair[@]}" -z "${INTERVAL_MS:-100}" -n 20 -m 2 -u "$user" -w "$password" "${opts[@]}" 127.0.0.1 >"$d/out" 2>&1 || { tail "$d/out";tail -10 "$d/log";exit 1; }
 echo "$mode"
 grep -E 'tot_send_msgs|tot_recv_msgs|Total lost' "$d/out"|tail -4
 grep -Eq 'tot_recv_msgs=[1-9]' "$d/out"
 grep -Eq 'Total lost packets 0' "$d/out"
done

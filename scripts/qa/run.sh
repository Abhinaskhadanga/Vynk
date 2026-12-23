#!/usr/bin/env bash
# Run in isolated loopback fixtures. The test server never reads production secrets.
set -euo pipefail
cd "$(dirname "$0")/../.."
src=$PWD
suite=${2:-sharing}
case "$suite" in sharing|pipeline) ;; *) echo "Use sharing or pipeline"; exit 2;; esac
export PORT=${PORT:-3286}
temp=$(mktemp -d)
finish(){
 if [[ -n ${pid:-} ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true;fi
 rm -rf "$temp"
}
trap finish EXIT
case "${1:-stable}" in
 stable) bash scripts/build.sh ;;
 cloud)
  (cd cloud/Vynk-Cloudflare && node scripts/build.mjs)
  cp -r cloud/Vynk-Cloudflare/{dist,scripts,drizzle,package.json} "$temp/"
  cp -r scripts/{dev.mjs,qa} "$temp/scripts/"
  cd "$temp" ;;
 *) echo 'Use stable or cloud'; exit 2 ;;
esac
env -u GOOGLE_CLIENT_ID -u QA_TURN_SECRET CALL_QA=1 node scripts/dev.mjs > "$temp/server.log" 2>&1 &
pid=$!
for i in {1..80};do
 if ! kill -0 "$pid" 2>/dev/null;then cat "$temp/server.log";exit 1;fi
 if curl -fsS --max-time 1 "http://127.0.0.1:$PORT/qa/client.js" -o /dev/null 2>/dev/null;then break;fi
 sleep .1
done
node "$src/scripts/qa/$suite.cjs"

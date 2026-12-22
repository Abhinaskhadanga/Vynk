#!/usr/bin/env bash
# Offline compatibility check. Does not install anything or use the private key.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tools=${BUILD_TOOLS:-${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.0}
[[ $# == 2 ]] || { echo 'Usage: verify-update.sh older.apk newer.apk' >&2; exit 2; }
expected=$(cat "$here/signer.sha256")
[[ $expected =~ ^[0-9a-f]{64}$ ]] || exit 1
inspect(){
 local digest record version
 digest=$("$tools/apksigner" verify --print-certs "$1" | awk '/Signer #1 certificate SHA-256 digest:/{print $NF}')
 [[ $digest == "$expected" ]] || { echo "Different signing certificate for $1" >&2;return 1; }
 record=$("$tools/aapt" dump badging "$1"|sed -n '1p')
 [[ $record == "package: name='in.connectchat.stable' "* ]] || { echo "Different application ID for $1" >&2;return 1; }
 version=$(cut -d"'" -f4 <<<"$record")
 [[ "$version" =~ ^[0-9]+$ ]] || return 1
 echo "$version"
}
old=$(inspect "$1")
new=$(inspect "$2")
(( new > old )) || { echo 'The replacement must have a higher version code.' >&2;exit 1; }
echo "Matching Stable package and certificate, version code $old to $new"

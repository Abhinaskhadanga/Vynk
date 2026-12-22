#!/usr/bin/env bash
set -euo pipefail
mode=${1:?Use signed or unsigned}
[[ "$mode" == signed || "$mode" == unsigned ]]
version=$(node -p 'require("./package.json").version')
base="Vynk-$version"
name=$base
if [[ "$mode" == unsigned ]]; then name="$base-unsigned";fi
artifact="android/out/$name.apk"
tools=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
test -s "$artifact"
"$tools/zipalign" -c 4 "$artifact"
badging=$("$tools/aapt" dump badging "$artifact")
[[ "$badging" == "package: name='in.connectchat.stable' "* && "$badging" == *"versionName='$version'"* ]]
bash android/tests/verify-launcher.sh "$artifact"
if [[ "$mode" == signed ]]; then
 cert=$("$tools/apksigner" verify --print-certs "$artifact" | awk '/Signer #1 certificate SHA-256 digest:/{print $NF}')
 [[ "$cert" == "$(cat android/signer.sha256)" ]]
elif "$tools/apksigner" verify "$artifact" >/dev/null 2>&1; then
 echo 'Unexpected signer for unsigned build'; exit 1
fi
# Always exercise the complete site and update tests in a temporary copy.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git archive HEAD | tar -xf - -C "$tmp"
mkdir -p "$tmp/release"
cp "$artifact" "$tmp/release/$base.apk"
export VYNK_BUILD_SHA256
VYNK_BUILD_SHA256=$(sha256sum "$artifact" | cut -d' ' -f1)
(cd "$tmp"; npm test; ANDROID_UPDATE_TEST=1 node scripts/check-update.mjs; bash android/tests/check-live.sh; cd public-link; node build.mjs)
mkdir -p artifacts
cp "$artifact" "artifacts/$name.apk"
cp "docs/releases/v$version.md" "artifacts/$name.md"
# Use a tracked source archive only. Never package the running workspace.
mkdir -p "$tmp/zip/$name"
git archive HEAD | tar -xf - -C "$tmp/zip/$name"
if [[ "$mode" == signed ]]; then
 mkdir -p "$tmp/zip/$name/release"
 cp "$artifact" "$tmp/zip/$name/release/"
 (cd "$tmp/zip/$name/release"; sha256sum "$name.apk" > SHA256SUMS)
 cp -r "$tmp/dist" "$tmp/zip/$name/"
else
 echo 'UNSIGNED test build. Cannot update Vynk Stable. No deployable update server included.' > "$tmp/zip/$name/UNSIGNED.txt"
 cp "$artifact" "$tmp/zip/$name/"
 cat "$tmp/zip/$name/UNSIGNED.txt" "docs/releases/v$version.md" >"artifacts/$name.md"
fi
root=$PWD
rm -f "artifacts/$name.zip"
(cd "$tmp/zip";zip -qr "$root/artifacts/$name.zip" "$name")
(cd artifacts; unzip -tq "$name.zip"; sha256sum "$name.apk" "$name.zip" "$name.md" > SHA256SUMS)

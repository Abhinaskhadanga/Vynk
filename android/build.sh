#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK directory}"
tools=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
jarfile=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
if [[ "${VYNK_UNSIGNED:-0}" != 1 ]]; then
 : "${KEYSTORE:?Supply the original absolute path to the Stable signing key. No temporary key is generated.}"
 : "${STOREPASS_FILE:?Supply an absolute path to the private password file.}"
 [[ "$KEYSTORE" = /* && "$STOREPASS_FILE" = /* && -f "$KEYSTORE" && -f "$STOREPASS_FILE" ]] || { echo 'Signing files unavailable.' >&2; exit 1; }
 expected=$(cat signer.sha256)
 [[ "$expected" =~ ^[a-f0-9]{64}$ ]] || exit 1
 actual=$(keytool -exportcert -alias connectchat -keystore "$KEYSTORE" -storepass:file "$STOREPASS_FILE" | sha256sum | cut -d' ' -f1)
 [[ "$actual" == "$expected" ]] || { echo 'Wrong signing certificate. Build stopped.' >&2; exit 1; }
fi
out="$PWD/out"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{generated,classes,dex}
(cd .. && ANDROID_BUNDLE_ONLY=1 bash scripts/build.sh)
mkdir "$work/assets"
kit="${WEBKIT_AAR:-$work/webkit.aar}"
if [[ ! -f "$kit" ]];then
 curl -fsSL --retry 2 https://dl.google.com/dl/android/maven2/androidx/webkit/webkit/1.14.0/webkit-1.14.0.aar -o "$kit"
fi
echo "265604786ea1c9679e3f860f7f13072375c141f46db9092ed8ef5ecd599a516d  $kit" | sha256sum -c -
unzip -p "$kit" classes.jar >"$work/webkit.jar"
cp ../QR-LICENSE.txt "$work/assets/androidx-license.txt"
cp ../MI-GAN-LICENSE.txt "$work/assets/mi-gan-license.txt"
cp ../ONNX-RUNTIME-LICENSE.txt "$work/assets/onnx-runtime-license.txt"
node bundle.mjs "$work/assets"
packages=$(python3 firebase.py "$work" "$tools")
resources=()
for item in "$work"/*.zip; do resources+=(-R "$item");done
"$tools/aapt2" compile --dir res -o "$work/res.zip"
"$tools/aapt2" link --auto-add-overlay --extra-packages "$packages" "${resources[@]}" -A "$work/assets" --manifest AndroidManifest.xml -I "$jarfile" --java "$work/generated" -o "$work/app.apk" "$work/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -encoding UTF-8 -classpath "$work/webkit.jar$(printf ":%s" "$work"/lib/*.jar)" -bootclasspath "$tools/core-lambda-stubs.jar:$jarfile" -d "$work/classes" $(find src "$work/generated" -name '*.java')
java -Xmx1200m -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib "$jarfile" --min-api 26 --output "$work/dex" "$work/webkit.jar" "$work"/lib/*.jar $(find "$work/classes" -name '*.class')
(cd "$work/dex";zip -q ../app.apk classes*.dex)
"$tools/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
fingerprint(){
 "$tools/apksigner" verify --print-certs "$1" | awk '/Signer #1 certificate SHA-256 digest:/{print $NF}'
}
inspect(){
 local record
 record=$("$tools/aapt" dump badging "$1" | sed -n '1p')
 [[ "$record" == "package: name='in.connectchat.stable' "* ]] || { echo 'Unexpected Android package' >&2;return 1; }
 printf '%s\n' "$record" | cut -d"'" -f4
}
version=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)
[[ "$version" =~ ^[0-9][0-9a-zA-Z.-]*$ ]] || exit 1
code=$(inspect "$work/aligned.apk")
[[ "$code" =~ ^[0-9]+$ ]] || exit 1
if [[ "${VYNK_UNSIGNED:-0}" == 1 ]]; then
 "$tools/zipalign" -c 4 "$work/aligned.apk"
 mv "$work/aligned.apk" "$out/Vynk-$version-unsigned.apk"
 echo "Unsigned test artifact only. Cannot update Vynk Stable."
 exit 0
fi
if [[ -n "${PREVIOUS_APK:-}" ]];then
 old=$(inspect "$PREVIOUS_APK")
 [[ "$old" =~ ^[0-9]+$ && "$code" -gt "$old" ]] || { echo 'Increase versionCode to update the previous build.' >&2; exit 1; }
 [[ "$(fingerprint "$PREVIOUS_APK")" == "$expected" ]] || { echo 'Previous APK signer mismatch.' >&2; exit 1; }
elif [[ "$code" != 371 && "$code" != 370 ]];then
 echo 'Supply PREVIOUS_APK for the upgrade check.' >&2;exit 1
fi
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-key-alias connectchat --ks-pass "file:$STOREPASS_FILE" --out "$work/signed.apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$work/signed.apk"
[[ "$(fingerprint "$work/signed.apk")" == "$expected" ]] || exit 1
"$tools/zipalign" -c 4 "$work/signed.apk"
mv "$work/signed.apk" "$out/Vynk-$version.apk"
echo "Verified Stable release $version ($code)"

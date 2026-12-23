#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
web="$PWD/../Vynk-Cloudflare"
tools="${BUILD_TOOLS:-${ANDROID_HOME:-$PWD/sdk}/build-tools/35.0.0}"
jar="${ANDROID_JAR:-${ANDROID_HOME:-$PWD/sdk}/platforms/android-35/android.jar}"
if [[ ! -f "$jar" && -f "$PWD/sdk/platform/android-35/android.jar" ]];then jar="$PWD/sdk/platform/android-35/android.jar";fi
if [[ ! -x "$tools/aapt2" && -d "$PWD/sdk/tools/android-15" ]];then tools="$PWD/sdk/tools/android-15";fi
node "$web/scripts/build.mjs"
work="$PWD/build"
rm -rf "$work"
mkdir -p "$work"/{classes,gen,dex,assets}
node android/cloud-assets.mjs "$web" "$work/assets"
"$tools/aapt2" compile --dir android/res -o "$work/res.zip"
"$tools/aapt2" link -A "$work/assets" -I "$jar" --manifest android/AndroidManifest.xml --java "$work/gen" -o "$work/base.apk" "$work/res.zip"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -encoding UTF-8 -bootclasspath "$tools/core-lambda-stubs.jar:$jar" -d "$work/classes" $(find android/src "$work/gen" -name '*.java')
java -Xmx1200m -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib "$jar" --min-api 26 --output "$work/dex" $(find "$work/classes" -name '*.class')
(cd "$work/dex" && zip -q ../base.apk classes*.dex)
"$tools/zipalign" -f -P 16 4 "$work/base.apk" "$work/aligned.apk"
"$tools/aapt" dump badging "$work/aligned.apk" | sed -n '1p;/launchable-activity/p;/^application-label:/p'

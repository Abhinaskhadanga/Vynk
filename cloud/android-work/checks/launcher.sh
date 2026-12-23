#!/usr/bin/env bash
# Inspect the final, signed APK, not the source manifest.
set -euo pipefail
apk=${1:?Pass an APK}
tools=${BUILD_TOOLS:-"${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.0"}
info=$("$tools/aapt" dump badging "$apk")
grep -Fq "application-label:'Vynk Cloud'" <<<"$info"
grep -E "^launchable-activity: .*MainActivity' +label='Vynk Cloud' +icon='[^']*vynk_launcher" <<<"$info"
manifest=$("$tools/aapt" dump xmltree "$apk" AndroidManifest.xml)
grep -q 'android:roundIcon' <<<"$manifest"
files=$(unzip -Z1 "$apk")
for density in mdpi hdpi xhdpi xxhdpi xxxhdpi;do
 grep -Eq "^res/mipmap-$density(-v[0-9]+)?/vynk_launcher.png$" <<<"$files"
done
icon=res/mipmap-anydpi-v26/vynk_launcher.xml
xml=$("$tools/aapt" dump xmltree "$apk" "$icon")
for tag in adaptive-icon background foreground; do grep -q "E: $tag" <<<"$xml";done
grep -Eq '/vynk_foreground.png$' <<<"$files"
echo 'PASS Vynk launcher label, adaptive layers, round icon and five fallback sizes'

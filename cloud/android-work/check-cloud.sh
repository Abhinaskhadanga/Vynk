#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bash test-java.sh
java -m jdk.compiler/com.sun.tools.javac.Main -cp build/classes -d checks android/tests/ReleaseCheckTest.java
read -r version code size digest <<< "$(node -p 'let a=require("../Vynk-Cloudflare/release/android.json");[a.version,a.versionCode,a.bytes,a.sha256].join(" ")')"
java -ea -cp checks:build/classes in.vynk.cloud.ReleaseCheckTest "../Vynk-Cloudflare/release/Vynk-Cloud-$version.apk" "$version" "$code" "$size" "$digest"

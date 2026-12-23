#!/usr/bin/env bash
set -euo pipefail
v=$(node -p 'require("./package.json").version')
[[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "${TAG:-v$v}" == "v$v" ]]
grep -Fq "android:versionName=\"$v\"" android/AndroidManifest.xml
for path in worker/index.js worker/web/install.js public-link/entry.mjs; do
  grep -Fq "Vynk-$v.apk" "$path" || { echo "Stale version in $path"; exit 1; }
done
test -s "docs/releases/v$v.md"
while IFS= read -r -d '' path; do
  case "$path" in
    *.js|*.cjs|*.mjs) node --check "$path" ;;
    *.sh) bash -n "$path" ;;
    *.py) python3 -c 'import ast,sys,pathlib;ast.parse(pathlib.Path(sys.argv[1]).read_text())' "$path" ;;
    # Existing Cloud updater inputs are tracked in main. The Stable release
    # workflow still rejects arbitrary binaries and any modified old release.
    cloud/Vynk-Cloudflare/release/Vynk-Cloud-5.20.3.apk)
      echo "0df1c9ea0b782e53aa13a0dae09c656ecf81a6e0556c79b108958b5c511213cf  $path" | sha256sum -c - ;;
    cloud/Vynk-Cloudflare/release/Vynk-Cloud-5.20.4.apk)
      echo "f654a614d24e61ec03a10d4b195ccb709248c7ddd5eeea36daa88ec8c43f5700  $path" | sha256sum -c - ;;
    cloud/Vynk-Cloudflare/release/Vynk-Cloud-5.20.5.apk)
      echo "0d3f63570feb8225cea5135e4167adb20d08956ec08bacf02d210a0f361e72c2  $path" | sha256sum -c - ;;
    *.apk|*.aab|*.zip|*.p12|*.jks|*.key|*.keystore|*.pem|*.ccb|*/.env|.env|*/google-services.json|google-services.json|dist/*|*/node_modules/*|android/out/*) echo "Remove $path from Git";exit 1 ;;
  esac
done < <(git ls-files -z)
if git grep -IlE -e '-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----|gh[pousr]_[[:alnum:]]{30,}|github_pat_[[:alnum:]_]{50,}|AKIA[A-Z0-9]{16}' -- .; then
 echo "Review possible credentials above"
 exit 1
fi
echo "Source and version checks passed for $v"

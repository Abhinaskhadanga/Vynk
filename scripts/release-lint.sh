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
    *.apk|*.aab|*.zip|*.p12|*.jks|*.key|*.keystore|*.pem|*.ccb|*/.env|.env|*/google-services.json|google-services.json|dist/*|*/node_modules/*|android/out/*) echo "Remove $path from Git";exit 1 ;;
  esac
done < <(git ls-files -z)
if git grep -IlE -e '-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----|gh[pousr]_[[:alnum:]]{30,}|github_pat_[[:alnum:]_]{50,}|AKIA[A-Z0-9]{16}' -- .; then
 echo "Review possible credentials above"
 exit 1
fi
echo "Source and version checks passed for $v"

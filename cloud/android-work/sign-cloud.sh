#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tools="${BUILD_TOOLS:-${ANDROID_HOME:-$PWD/sdk}/build-tools/35.0.0}"
if [[ ! -x "$tools/apksigner" && -d "$PWD/sdk/tools/android-15" ]]; then tools="$PWD/sdk/tools/android-15";fi
key="${VYNK_KEY:-$PWD/private/Vynk-Cloud-Release.p12}"
secret="${VYNK_PASSWORD_FILE:-$PWD/private/Vynk-Cloud-Key-Password.txt}"
release=../Vynk-Cloudflare/release
test -s "$key" && test -s "$secret" || { echo "Missing Vynk Cloud signing files" >&2; exit 1; }
"$tools/apksigner" sign --ks "$key" --ks-type PKCS12 --ks-key-alias vynk-cloud --ks-pass "file:$secret" --v4-signing-enabled false --out build/signed.apk build/aligned.apk
"$tools/zipalign" -c -P 16 4 build/signed.apk
certs=$("$tools/apksigner" verify --print-certs build/signed.apk)
fingerprint=$(awk '/Signer #[0-9]+ certificate SHA-256 digest:/{print $NF}' <<< "$certs")
[[ "$fingerprint" == "$(cat android/signer.sha256)" ]] || { echo "Unexpected signer. Release cancelled." >&2; exit 1; }
"$tools/aapt" dump badging build/signed.apk >build/badging.txt
BUILD_TOOLS="$tools" bash checks/launcher.sh build/signed.apk
mkdir -p "$release"
node --input-type=module - "$release" <<'JS'
import fs from 'node:fs'
import crypto from 'node:crypto'
const dir=process.argv[2],file=dir+'/android.json'
const [,packageName,code,version]=fs.readFileSync('build/badging.txt','utf8').match(/^package: name='(in\.vynk\.cloud)' versionCode='([0-9]+)' versionName='(\d{1,5}\.\d{1,5}\.\d{1,5})'/)
const versionCode=Number(code),data=fs.readFileSync('build/signed.apk')
const sha256=crypto.createHash('sha256').update(data).digest('hex')
const name='Vynk-Cloud-'+version+'.apk'
if(fs.existsSync(file)){
 const last=JSON.parse(fs.readFileSync(file,'utf8'))
 if (last.sha256!==sha256 && (last.versionCode>=versionCode||last.version===version)) throw Error('Increment both versionName and versionCode for a new release.')
}
if(data.length>25*1024*1024)throw Error('APK exceeds asset size limit')
fs.writeFileSync(dir+'/'+name,data)
const info={packageName,version,versionCode,bytes:data.length,sha256,path:'/download/'+name}
fs.writeFileSync(file,JSON.stringify(info,null,2)+'\n')
console.log(info)
JS

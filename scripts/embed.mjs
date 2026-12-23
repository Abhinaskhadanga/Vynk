import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const assets={}
for(const folder of ['local/public','worker/web']){
 for(const file of fs.readdirSync(folder)){
  let data=fs.readFileSync(folder+'/'+file)
  assets[file]=data.toString('base64')
 }
}
function change(file,fn){assets[file]=Buffer.from(fn(Buffer.from(assets[file],'base64').toString())).toString('base64')}
change('index.html',s=>s.replace('</head>','<link rel="stylesheet" href="/calls.css"><script src="/calls.js" defer></script><link rel="stylesheet" href="/location.css"><script src="/studio.js" defer></script><script src="/location.js" defer></script><link rel="stylesheet" href="/glass.css"><script src="/glass.js" defer></script><script src="/quick.js" defer></script></head>').replace('v2.2','v5.20.0'))
change('app.js',s=>s.replace("},45000)","},55000)"))
const code=fs.readFileSync('worker/index.js','utf8')
assets['ui.js']=Buffer.from('window.hostedChat=true;\n'+Buffer.from(assets['ui.js'],'base64').toString()).toString('base64')
// The APK keeps individual assets so its native transport hooks stay independent.
const sourceOf=name=>Buffer.from(assets[name],'base64').toString()
change('fast-worker.js',s=>sourceOf('crypto-client.js')+'\n;\n'+s)
const fastRevision=createHash('sha256').update(sourceOf('fast-worker.js')).digest('hex').slice(0,20)
change('quick.js',s=>s.replace('FAST_REVISION',fastRevision))
// Start the asynchronous preview lookup during web navigation, in parallel with
// the stylesheet and application bundle. The only inline script is hash-pinned.
// Android uses the same readPreview function after the native lock check.
const launchSource=sourceOf('quick.js')
const readFn=launchSource.slice(launchSource.indexOf('async function readPreview('),launchSource.indexOf(' function start(){'))
if(!readFn.includes('crypto.subtle.decrypt'))throw Error('Preview reader missing')
const prime='(()=>{try{const tag=document.querySelector("meta[name=vynk-cache]")?.content;'+
 'if(!tag||location.hash||location.search.includes("calls=1")||localStorage.getItem("cc-app-lock-v1")==="on")return;'+
 'const run=()=>Promise.resolve();'+readFn+';document.documentElement.classList.add("v-boot");'+
 'setTimeout(()=>document.documentElement.classList.remove("v-boot"),2200);'+
 'window.vynkPrime=readPreview(tag).catch(()=>null)}catch{}})()'
const primeHash=createHash('sha256').update(prime).digest('base64')
const bundles={}
function webSource(file){
 const text=sourceOf(file)
 if(file==='app.js')return text.replace('if(changed)renderList();','if(changed&&!first)renderList();')
 if(file!=='quick.js')return text
 return text
  .replace('readPreview(tag).then(data=>{','const launch=window.vynkPrime||readPreview(tag);delete window.vynkPrime;launch.then(data=>{')
}
const releaseVersion=JSON.parse(fs.readFileSync('package.json')).version
const apk=process.env.ANDROID_BUNDLE_ONLY?Buffer.alloc(0):fs.readFileSync('release/Vynk-'+releaseVersion+'.apk')
const apkHash=createHash('sha256').update(apk).digest('hex')
if(!process.env.ANDROID_BUNDLE_ONLY&&apkHash!==(process.env.VYNK_BUILD_SHA256||'5859aa81ac421d77706cde9438a697371fc6a189b165769ff5dac14ae2f74dae'))throw Error('Unexpected Android release')
let web=sourceOf('index.html').replace('</head>','<link rel="stylesheet" href="/install.css"><script defer src="/install.js"></script></head>')
for(const [ext,pattern] of [['js',/<script [^>]*src="\/([^"]+\.js)"[^>]*><\/script>/g],['css',/<link rel="stylesheet" href="\/([^"]+\.css">)/g]]){
 const files=Array.from(web.matchAll(pattern),m=>m[1].replace(/">$/,''))
 if(!files.length)throw Error('Missing '+ext)
 const combined=files.map(webSource).join(ext==='js'?'\n;\n':'\n')
 const optimized=process.env.ESBUILD?execFileSync(process.env.ESBUILD,['--loader='+ext,'--minify','--target=es2020','--legal-comments=inline'],{input:combined,maxBuffer:8000000}):Buffer.from(combined)
 const hash=createHash('sha256').update(optimized).digest('hex').slice(0,20)
 const path='shell-'+hash+'.'+ext
 assets['optimized.'+ext]=optimized.toString('base64')
 if(!process.env.ANDROID_BUNDLE_ONLY){
  const body=Buffer.concat([optimized,Buffer.from(ext==='js'?'\n;\n':'\n')])
  assets['optimized.'+ext+'.gz']=gzipSync(body,{level:9}).toString('base64')
 }
 bundles[path]=['optimized.'+ext]
 let first=true
 web=web.replace(pattern,()=>{
  if(!first)return ''
  first=false
  return ext==='js'?'<script defer src="/'+path+'"></script>':'<link rel="stylesheet" href="/'+path+'">'
 })
}
assets['web.html']=Buffer.from(web).toString('base64')
const manifest=fs.readFileSync('android/AndroidManifest.xml','utf8')
const version=manifest.match(/android:versionName="([^"]+)"/)[1]
const versionCode=Number(manifest.match(/android:versionCode="(\d+)"/)[1])
if(version!==JSON.parse(fs.readFileSync('package.json')).version||!versionCode)throw Error('Release version mismatch')
const info={version,versionCode,bytes:apk.length,sha256:apkHash}
fs.writeFileSync('dist/server/index.js',code+'\nconst prime='+JSON.stringify(prime)+'\nconst primeHash='+JSON.stringify(primeHash)+'\nconst fastRevision='+JSON.stringify(fastRevision)+'\nconst releaseInfo='+JSON.stringify(info)+'\nconst androidRelease='+JSON.stringify(apk.toString('base64'))+'\nconst bundles='+JSON.stringify(bundles)+'\nconst assets='+JSON.stringify(assets)+'\n')

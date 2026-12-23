import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
fs.rmSync('dist',{recursive:true,force:true})
for (const dir of ['dist/client','dist/server']) fs.mkdirSync(dir,{recursive:true})
const releaseInfo=JSON.parse(fs.readFileSync('release/android.json','utf8'))
const {version,versionCode,packageName,sha256}=releaseInfo
if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)||packageName!=='in.vynk.cloud'||
 !Number.isSafeInteger(versionCode)||versionCode<702||releaseInfo.path!=='/download/Vynk-Cloud-'+version+'.apk')throw Error('Invalid release metadata')
const apk=fs.readFileSync('release/Vynk-Cloud-'+version+'.apk')
if(!apk.length||apk.length!==releaseInfo.bytes||createHash('sha256').update(apk).digest('hex')!==sha256)throw Error('APK verification failed')
fs.mkdirSync('dist/client/download',{recursive:true})
fs.writeFileSync('dist/client'+releaseInfo.path,apk)
const apkLabel='Android 8+ · v'+version+' · '+(apk.length/1e6).toFixed(1)+' MB'
const apkButton='<a class="vynk-apk" href="/download/Vynk-Cloud.apk" download><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>Download APK</a>'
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
const code=fs.readFileSync('worker/media.js','utf8')+'\n'+fs.readFileSync('worker/index.js','utf8')
assets['ui.js']=Buffer.from('window.hostedChat=true;\n'+Buffer.from(assets['ui.js'],'base64').toString()).toString('base64')

const sourceOf=name=>Buffer.from(assets[name],'base64').toString()
change('fast-worker.js',s=>sourceOf('crypto-client.js')+'\n;\n'+s)
const fastRevision=createHash('sha256').update(sourceOf('fast-worker.js')).digest('hex').slice(0,20)
change('quick.js',s=>s.replace('FAST_REVISION',fastRevision))
// Start the asynchronous preview lookup during web navigation, in parallel with
// the stylesheet and application bundle. The only inline script is hash-pinned.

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
 return text.replace("run({op:'ready'}).catch(()=>{})","setTimeout(()=>{if(tag)run({op:'ready'}).catch(()=>{})},850)")
  .replace('readPreview(tag).then(data=>{','const launch=window.vynkPrime||readPreview(tag);delete window.vynkPrime;launch.then(data=>{')
}
change('about.html',s=>s.replace('__APK_BUTTON__',apkButton).replace('__APK_LABEL__',apkLabel))
let web=sourceOf('index.html')
 .replace('</p></section><section class="auth-panel">','</p><div class="apk-offer">'+apkButton+'<span>'+apkLabel+'</span></div></section><section class="auth-panel">')
 .replace('</head>','<link rel="stylesheet" href="/install.css"><script defer src="/install.js"></script></head>')
for(const [ext,pattern] of [['js',/<script [^>]*src="\/([^"]+\.js)"[^>]*><\/script>/g],['css',/<link rel="stylesheet" href="\/([^"]+\.css">)/g]]){
 const files=Array.from(web.matchAll(pattern),m=>m[1].replace(/">$/,''))
 if(!files.length)throw Error('Missing '+ext)
 const combined=files.map(webSource).join(ext==='js'?'\n;\n':'\n')
 const optimized=Buffer.from(combined)
 const hash=createHash('sha256').update(optimized).digest('hex').slice(0,20)
 const path='shell-'+hash+'.'+ext
 assets['optimized.'+ext]=optimized.toString('base64')
 bundles[path]=['optimized.'+ext]
 let first=true
 web=web.replace(pattern,()=>{
  if(!first)return ''
  first=false
  return ext==='js'?'<script defer src="/'+path+'"></script>':'<link rel="stylesheet" href="/'+path+'">'
 })
}
assets['web.html']=Buffer.from(web).toString('base64')
// Keep dynamic HTML, per-worker policies, and the session tag in the Worker.
// Pinned JS and CSS, icons and audio can be served by Cloudflare directly.
const staticFiles=[]
function publish(key,value){
 fs.writeFileSync('dist/client/'+key,Buffer.from(value,'base64'))
 staticFiles.push(key)
}
for(const [path,[key]] of Object.entries(bundles)){
 publish(path,assets[key]);delete assets[key]
}
for(const key of Object.keys(assets)){
 if(/\.(mp3|webp|png|svg|json)$/.test(key)){
  publish(key,assets[key]);delete assets[key]
 }
}
fs.writeFileSync('dist/client/_headers',[
 '/*','  X-Content-Type-Options: nosniff','  Referrer-Policy: no-referrer',
 '/shell-*','  Cache-Control: public, max-age=31536000, immutable',''
].join('\n'))
const server=[code,'const staticFiles=new Set('+JSON.stringify(staticFiles)+')']
for(const [key,val] of Object.entries({prime,primeHash,fastRevision,releaseInfo,assets})){
 server.push('const '+key+'='+JSON.stringify(val))
}
fs.writeFileSync('dist/server/index.js',server.join('\n')+'\n')
console.log('Built Vynk 5.20.0 with '+staticFiles.length+' static files and Vynk Cloud '+version+'.')

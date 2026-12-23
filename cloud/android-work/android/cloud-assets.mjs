import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const manifest=fs.readFileSync(fileURLToPath(new URL('./AndroidManifest.xml',import.meta.url)),'utf8')
const version=manifest.match(/android:versionName="([0-9.]+)"/)[1]
const project=path.resolve(process.argv[2])
const dest=path.resolve(process.argv[3])
const code=fs.readFileSync(path.join(project,'dist/server/index.js'),'utf8')
const prefix='\nconst assets='
const assets=JSON.parse(code.slice(code.lastIndexOf(prefix)+prefix.length))
const origin='https://vynk.abhinas-apps.workers.dev'
fs.mkdirSync(dest,{recursive:true})
for(const name of fs.readdirSync(path.join(project,'dist/client'))){
 if(!/^[a-z0-9.-]+\.(mp3|svg|webp|png|json)$/i.test(name))continue
 fs.copyFileSync(path.join(project,'dist/client',name),path.join(dest,name))
}
for (const [name,encoded] of Object.entries(assets)){
 if(!/^[a-z0-9.-]+$/i.test(name)||['sw.js','web.html','install.js','install.css','robots.txt','sitemap.xml','about.html'].includes(name))continue
 let text=Buffer.from(encoded,'base64').toString('utf8').replaceAll('__VYNK_ORIGIN__',origin)
 if(name==='calls.js') text=text.replace("const callWorker='serviceWorker' in navigator?", "const callWorker=false?")
 if(name==='ui.js') text=text.replace('from your browser','from your phone')
 if(name==='app.js') text=text
   .replace('let r=await fetch(apiPath(p),','let r;try{r=await fetch(apiPath(p),')
   .replace('let x=await r.json()','}catch(e){throw Error("Server unreachable. Check your connection and try again.")}let x=await r.json()')
   .replace('if(e.status===401){if(user','if(e.status===401){if($("authError").textContent.startsWith("Server unreachable"))$("authError").textContent="";if(user')
    +'\nwindow.addEventListener("online",()=>{if(!user)sync()});\n'
 if(name==='recovery.js') text=text
   .replace(/^  button\(box,'(?:Use a passkey|Set up a passkey)'.*$/gm,'')
   .replace(/^  if\(methods.some\(m=>m.kind==='passkey'\)\).*$/gm,'')
   .replace(",btn('Sign in with a passkey',()=>direct(false),'quick-option')",'')
   .replace("if(android&&['#sign-in-passkey','#sign-in-biometric'].includes(location.hash))","if(android&&location.hash==='#sign-in-biometric')")
   .replace('Sign in with your password or passkey first.','Sign in with your password first.')
 if(name==='index.html') text=text.replace('<h1>Vynk</h1>','<h1>Vynk Cloud</h1>')
 text=text.replaceAll('5.20.0',version)
 fs.writeFileSync(path.join(dest,name),text)
}
for(const name of ['QR-LICENSE','MI-GAN-LICENSE','ONNX-RUNTIME-LICENSE']){
 fs.copyFileSync(path.join(project,name+'.txt'),path.join(dest,name.toLowerCase()+'.txt'))
}

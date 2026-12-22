import fs from 'node:fs'
const source=fs.readFileSync('../dist/server/index.js','utf8')
const assets=JSON.parse(source.slice(source.lastIndexOf('\nconst assets=')+14))
for(const [name,encoded] of Object.entries(assets)){
 if(name.startsWith('optimized.'))continue
 if(!/^[a-z0-9.-]+$/i.test(name)||name==='sw.js')continue
 let data=Buffer.from(encoded,'base64')
 if(name==='calls.js') data=Buffer.from(data.toString().replace("const callWorker='serviceWorker' in navigator?", "const callWorker=false?"))
 if(name==='ui.js')data=Buffer.from(data.toString().replace('from your browser','from your phone'))
 if(name==='app.js') data=Buffer.from(data.toString()
 .replace('let r=await fetch(apiPath(p),','let r;try{r=await fetch(apiPath(p),')
 .replace('let x=await r.json()','}catch(e){throw Error("Server unreachable. Check your connection and try again.")}let x=await r.json()')
 .replace('if(e.status===401){if(user','if(e.status===401){if($("authError").textContent.startsWith("Server unreachable"))$("authError").textContent="";if(user')
 +'\nwindow.addEventListener("online",()=>{if(!user)sync()});\n')
 fs.writeFileSync(process.argv[2]+'/'+name,data)
}

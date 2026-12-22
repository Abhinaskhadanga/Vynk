// Local real-model fixtures. The UI uses an in-memory test worker and encrypted messages.
const http=require('node:http'),fs=require('node:fs'),{spawn}=require('node:child_process')
const dir=process.env.ASR_DIR
if(!dir)throw Error('Set ASR_DIR to the directory containing the speech fixtures')
const server=http.createServer((req,res)=>{
 const file=req.url.slice('/fixtures/'.length).replace('/','.')
 if(!req.url.startsWith('/fixtures/')||!/^(?:or|hi|ort)[a-z0-9.-]+$/.test(file)||!fs.existsSync(dir+'/'+file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Length',fs.statSync(dir+'/'+file).size)
 fs.createReadStream(dir+'/'+file).pipe(res)
})
server.listen(38623,'127.0.0.1',async()=>{
 try{
  for(const language of (process.env.LANGS||'or,hi').split(',')){
   const code=await new Promise(resolve=>spawn(process.execPath,['scripts/check-layout.cjs'],{env:{...process.env,INDIC:language},stdio:'inherit'}).on('exit',resolve))
   if(code!==0)process.exitCode=1
  }
 }finally{server.close()}
})

import fs from 'node:fs'
export async function fixture(app,env){
 const cookies={}
 const accounts=[]
 async function send(side,path,data){
  const r=await app.fetch(new Request('https://fixture.test/api/'+path,{method:data?'POST':'GET',headers:{'content-type':'application/json',cookie:cookies[side]||''},body:data?JSON.stringify(data):undefined}),env)
  if(r.headers.has('set-cookie'))cookies[side]=r.headers.get('set-cookie').split(';')[0]
  if(!r.ok)throw Error('Fixture failed '+path)
  return r.json()
 }
 for(const side of ['a','b']){
  await send(side,'signup',{name:'Media '+side,handle:'qa_'+side,password:crypto.randomUUID()})
  accounts.push((await send(side,'state')).user.id)
 }
 await send('a','chat',{people:[accounts[1]]})
 const base=await (await app.fetch(new Request('https://fixture.test/'),env)).text()
 return (req,res)=>{
  if(req.url==='/'){res.setHeader('content-type','text/html');res.end(fs.readFileSync('scripts/qa/index.html'));return true}
  if(req.url==='/qa/a'||req.url==='/qa/b'){
   res.setHeader('content-type','text/html')
   res.end(base.replace('</head>','<script src="/qa/client.js"></script></head>'));return true
  }
  if(req.url==='/qa/client.js'){res.setHeader('content-type','text/javascript');res.end(fs.readFileSync('scripts/qa/client.js'));return true}
  if(req.headers['x-qa'])req.headers.cookie=cookies[req.headers['x-qa']]
 }
}

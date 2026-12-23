// Test the optional local Node server with an empty, temporary database.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
;(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vynk-qa-'))
 const port=process.env.PORT||3390
 const server=spawn(process.execPath,['local/server.js'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:tmp}})
 let browser
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',()=>no(Error('Server stopped')))})
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium'})
  const errors=[]
  const [a,b]=await Promise.all(['alice','bob'].map(async handle=>{
   const p=await browser.newPage({viewport:{width:375,height:730}})
   p.setDefaultTimeout(7000)
   p.on('pageerror',e=>errors.push(e.message))
   p.on('response',r=>{if(r.status()===404&&!r.url().includes('/api/'))errors.push(new URL(r.url()).pathname)})
   await p.goto('http://127.0.0.1:'+port)
   await p.click('#signupTab')
   await p.fill('#authName',handle)
   await p.fill('#authHandle',handle+'_local')
   await p.fill('#authPassword',require('node:crypto').randomUUID())
   await p.click('#authSubmit')
   await p.waitForSelector('#app:visible')
   await p.waitForFunction(()=>user&&navigator.serviceWorker.controller!==undefined)
   await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
   return p
  }))
  const cid=await a.evaluate(async id=>(await api('chat',{people:[id]})).id,await b.evaluate(()=>user.id))
  for(const p of [a,b])await p.evaluate(async cid=>{await sync();await openChat(cid)},cid)
  await a.evaluate(async()=>{
   const c=el('canvas');c.width=120;c.height=60
   const blob=await new Promise(r=>c.toBlob(r))
   $('message').value='Look at example.org'
   await sendFile(new File([blob],'test.png',{type:'image/png'}))
  })
  await a.locator('.photo-quality').getByText('HD',{exact:true}).click()
  await a.locator('.send-photo').click()
  await a.locator('#dialog').waitFor({state:'hidden'})
  await b.evaluate(()=>sync())
  await b.waitForFunction(()=>document.querySelector('.chat-photo')?.naturalWidth===120)
  assert.match(await b.locator('.photo-badge').textContent(),/HD/)
  assert.equal(await b.locator('.chat-url').getAttribute('href'),'https://example.org/')
  assert.deepEqual(errors,[])
  console.log('PASS standalone server assets, service worker, signup, HD image, size badge and link')
 }finally{
  await browser?.close()
  server.kill()
  fs.rmSync(tmp,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})

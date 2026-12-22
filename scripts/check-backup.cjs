// Run against a fresh local dev server on port 3398 with Playwright installed.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 const errors=[],legacy=process.env.LEGACY_BACKUP_JS
 try{
 async function signup(width,name){
 const page=await browser.newPage({viewport:{width,height:740}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.setDefaultTimeout(6500)
 if(legacy&&width===360)await page.route('**/backup.js*',r=>r.fulfill({path:legacy,contentType:'application/javascript'}))
 await page.goto('http://127.0.0.1:3398')
 await page.fill('#authName',name)
 await page.fill('#authHandle','sample_'+width)
 await page.fill('#authPassword','fooPhoto!0123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 return page
 }
 const a=await signup(360,'First Person'),b=await signup(1280,'Second Person')
 const id=await a.evaluate(()=>user.id)
 await b.evaluate(id=>api('chat',{people:[id]}),id)
 const pw='Test pass phrase 382!';const fs=require('node:fs')
 const picture=fs.readFileSync('local/public/icon-192.png').toString('base64')
 await a.waitForFunction(()=>chats.length===1)
 const cid=await a.evaluate(async picture=>{
  const cid=chats[0].id
  await api('message',{cid,body:'private backup sample'})
  await api('message',{cid,attachment:{name:'test.png',mime:'image/png',data:picture}})
  applyAppearance('amoled');localStorage.setItem('cc-theme','amoled');localStorage.setItem('cc-route','compat')
  localStorage.setItem(styleKey(),JSON.stringify({wall:'Mist',dim:25,sent:'#003366'}))
  const url=await compressPhoto(await (await fetch('/icon-192.png')).blob(),false)
  await individualStyle(user.id,cid,{wall:'Photo',photo:url,dim:40,received:'#00aaff'})
  return cid
 },picture)
 async function menu(p){
  await p.locator('[data-tab="settings"]:visible').first().click()
  await p.click('.setting:has-text("Backup & restore")')
 }
 const submit=p=>p.click('.backup-submit')
 await menu(a)
 await a.getByText('Create backup',{exact:true}).click()
 await a.fill('[placeholder="Backup password"]',pw)
 await a.fill('[placeholder="Repeat backup password"]',pw)
 const [download]=await Promise.all([a.waitForEvent('download'),submit(a)])
 const raw=fs.readFileSync(await download.path())
 assert.equal(raw.subarray(0,8).toString(),legacy?'CCBACK01':'CCBACK02')
 assert(!raw.includes('private backup sample')&&!raw.includes('cc-theme'))
 const candidate=async(p,bytes,pass)=>{
  await menu(p);await p.getByText('Restore from file',{exact:true}).click()
  await p.setInputFiles('#dialog input[type=file]',{name:'copy.ccb',mimeType:'application/octet-stream',buffer:bytes})
  await p.fill('[placeholder="Backup password"]',pass)
  await submit(p)
 }
 await candidate(b,raw,pw)
 await b.waitForSelector('text=belongs to another account')
 assert.equal(await b.evaluate(()=>localStorage.getItem('cc-theme')),null)
 const dest=await browser.newPage({viewport:{width:360,height:740}})
 dest.setDefaultTimeout(9500)
 dest.on('pageerror',e=>errors.push(e.message))
 await dest.goto('http://127.0.0.1:3398')
 await dest.evaluate(async()=>{await api('login',{handle:'sample_360',password:'fooPhoto!0123'});await sync()})
 await dest.waitForSelector('#app:visible')
 assert.equal(await dest.evaluate(()=>chats.length),1)
 await candidate(dest,raw,pw+'x')
 await dest.waitForSelector('text=Incorrect backup password')
 await dest.click('.dialog-top button')
 const corrupt=Buffer.from(raw);corrupt[corrupt.length-1]^=1
 await candidate(dest,corrupt,pw)
 await dest.waitForSelector('text=Incorrect backup password')
 assert.equal(await dest.evaluate(()=>localStorage.getItem('cc-theme')),null)
 await dest.click('.dialog-top button')
 await candidate(dest,raw,pw)
 await dest.waitForSelector('.backup-review')
 assert.equal(await dest.evaluate(()=>localStorage.getItem('cc-theme')),null)
 await dest.click('.backup-review .primary')
 await dest.click('text=Open Second Person')
 await dest.waitForSelector('#messages .bubble.mine')
 assert.equal(await dest.locator('#messages .bubble').count(),2)
 await dest.waitForFunction(()=>document.querySelector('#messages img')?.naturalWidth===192)
 await dest.reload();await dest.waitForSelector('#app:visible')
 const state=await dest.evaluate(async cid=>[localStorage.getItem('cc-theme'),localStorage.getItem('cc-route'),readChatStyle().sent,(await individualStyle(user.id,cid)).received,(await individualStyle(user.id,cid)).photo.startsWith('data:image/jpeg'),(await api('history?chat='+cid)).length],cid)
 assert.deepEqual(state,['amoled','compat','#003366','#00aaff',true,2])
 // Model a server missing its first two messages while leaving the conversation intact.
 const originals=await dest.evaluate(async cid=>(await api('history?chat='+cid)).map(m=>m.id),cid)
 assert.equal(originals.length,2)
 await dest.route('**/api/state?*',async route=>{
  const response=await route.fetch(),s=await response.json()
  if(s.messages)s.messages=s.messages.filter(m=>!originals.includes(m.id))
  await route.fulfill({response,json:s})
 })
 if(legacy){
 await dest.evaluate(async bytes=>{
   const db=await Backup.dbOpen()
   const tx=db.transaction('styles','readwrite')
   tx.objectStore('styles').put(new Blob([Uint8Array.from(bytes)]),['archive',user.id,1])
   await new Promise(ok=>tx.oncomplete=ok);db.close()
 },Array.from(raw))
 await menu(dest);await dest.click('text=Import 3.8 archive')
 await dest.fill('[placeholder="Backup password"]',pw);await submit(dest)

 }else await candidate(dest,raw,pw)
 await dest.click('.backup-review .primary')
 await dest.click('text=Open Second Person')
 await dest.waitForFunction(()=>document.querySelector('#messages img')?.naturalWidth===192)
 assert.equal(await dest.locator('#messages .restored-mark').count(),2)
 assert.ok((await dest.innerText('#messages')).includes('private backup sample'))
 await dest.fill('#message','new after restore')
 await dest.click('#compose .send')
 await dest.waitForSelector('#messages .body:has-text("new after restore")')
 assert.equal(await dest.locator('#messages .bubble').count(),3)
 await dest.reload();await dest.waitForSelector('#app:visible')
 await dest.locator('#list .chat-row').first().click()
 await dest.waitForSelector('#messages .restored-mark')
 await dest.waitForSelector('#messages .body:has-text("new after restore")')
 assert.equal(await dest.locator('#messages .bubble').count(),3)
 assert.equal(await dest.evaluate(async cid=>(await api('history?chat='+cid)).length,cid),3)
 await dest.unroute('**/api/state?*')
 // A new identity still needs the backup to read the two older encrypted rows.
 await dest.waitForFunction(ids=>ids.every(id=>document.querySelector('[data-message-id="'+id+'"] .restored-mark')),originals)
 assert.equal(await dest.locator('#messages .restored-mark').count(),2)
 assert.equal(await dest.locator('#messages .body:has-text("new after restore")').count(),1)
 assert.ok((await dest.innerText('#messages')).includes('private backup sample'))
 assert.equal(await dest.locator('#messages .bubble').count(),3)
 await dest.click('#back')
 await dest.evaluate(()=>customizeChats())
 await dest.setInputFiles('.chat-style input[accept="image/*"] >> nth=1','local/public/icon-192.png')
 await dest.waitForSelector('.colour-sample canvas:visible')
 await dest.click('.colour-sample canvas')
 assert.match(await dest.innerText('.colour-sample small'),/Sent colour set/)
 if(legacy){assert.deepEqual(errors,[]);console.log('PASS 3.8 file and saved archive');return}
 // Simulate the Android document writer and reassemble every chunk, then verify via the standard reader.
 await a.click('.dialog-top button')
 await a.evaluate(async()=>{
  Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' ConnectChatAndroid/3.9',configurable:true})
  const img=new Uint8Array(138000)
  for(let i=0;i<img.length;i+=60000)crypto.getRandomValues(img.subarray(i,i+60000))
  const photo='data:image/jpeg;base64,'+btoa(Array.from(img,x=>String.fromCharCode(x)).join(''))
  await individualStyle(user.id,chats[0].id,{wall:'Photo',photo,dim:35})
  window.parts=[];window.doneSaving=false
  window.prompt=(message,value)=>{
   const [,op,token,n]=message.split('.')
   if(op==='save'){
    window.total=Number(n);setTimeout(()=>Backup.part(token,0),10);return 'ready'
   }
   if(op==='chunk'){
    const end=Number(n)+atob(value).length
    window.parts.push(value)
    if(end===window.total){setTimeout(()=>{Backup.finish(token,true);window.doneSaving=true},5)}
    else setTimeout(()=>Backup.part(token,end),5)
    return 'ok'
   }
  }
 })
 await menu(a);await a.getByText('Create backup',{exact:true}).click()
 await a.fill('[placeholder="Backup password"]',pw);await a.fill('[placeholder="Repeat backup password"]',pw)
 await submit(a);await a.waitForFunction(()=>window.doneSaving)
 const parts=await a.evaluate(()=>window.parts)
 assert.ok(parts.length>=3)
 const fromAndroid=Buffer.concat(parts.map(v=>Buffer.from(v,'base64')))
 assert.equal(fromAndroid.length,await a.evaluate(()=>window.total))
 await dest.click('.dialog-top button')
 await candidate(dest,fromAndroid,pw);await dest.waitForSelector('.backup-review')
 console.log('PASS simulated Android chunked file transfer, length and decryption')
 assert.deepEqual(errors,[])
 console.log('PASS encrypted file between profiles, same account history, recovered image, theme, wallpaper, route, colour sampling, tamper, wrong account and password, original timeline, repeated restore, new messages, no duplicate messages')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

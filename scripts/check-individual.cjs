// Run against a fresh local dev server on port 3398 with Playwright installed.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 const errors=[]
 try{
 async function signup(width,name){
 const page=await browser.newPage({viewport:{width,height:740}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.setDefaultTimeout(6500)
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
 const c=await signup(412,'Third Person')
 await c.evaluate(id=>api('chat',{people:[id]}),id)
 await a.waitForFunction(()=>chats.length===2)
 const open=async name=>{
  if(await a.locator('#back').isVisible())await a.click('#back')
  await a.locator('#list .chat-row').filter({hasText:name}).click()
  await a.waitForSelector('#chatMenu:visible')
 }
 const edit=async p=>{
  await p.click('#chatMenu');await p.click('.chat-appearance')
  await p.waitForSelector('.style-scope')
 }
 const save=async p=>{
  await p.click('.style-actions .primary')
  await p.waitForSelector('#dialog',{state:'hidden'})
 }
 const checkStyle=async(p,wall,sent,received)=>{
  await p.waitForFunction(([wall,sent,received])=>{
   const n=document.querySelector('#messages'),s=n.style
   return s.background.includes(wall)&&s.getPropertyValue('--sent')===sent&&s.getPropertyValue('--received')===received
  },[wall,sent,received])
 }
 await open('Second Person');await edit(a)
 await a.click('[data-wall="Dusk"]')
 await a.click('[aria-label="Sent bubbles #0d634e"]')
 await a.fill('[aria-label="Received bubbles custom colour"]','#ffd881')
 await save(a)
 await checkStyle(a,'linear-gradient','#0d634e','#ffd881')
 await a.fill('#message','Message in chat two')
 await a.click('#compose .send')
 await b.locator('#list .chat-row').first().click()
 await b.waitForSelector('#messages .bubble:not(.mine)')
 await checkStyle(b,'','','')
 await open('Third Person');await edit(a)
 await a.setInputFiles('.chat-style input[type=file]:first-of-type','local/public/icon-512.png')
 await a.waitForSelector('[data-wall="Photo"][aria-pressed=true]')
 await a.fill('.wall-dim input','55')
 await a.click('[aria-label="Sent bubbles #30477a"]')
 await save(a)
 await checkStyle(a,'data:image/jpeg','#30477a','')
 await open('Second Person');await checkStyle(a,'linear-gradient','#0d634e','#ffd881')
 await a.reload();await a.waitForSelector('#app:visible')
 await open('Third Person');await checkStyle(a,'data:image/jpeg','#30477a','')
 await a.click('#back')
 const settings=async()=>{
  await a.locator('[data-tab="settings"]:visible').first().click()
  await a.click('.setting:has-text("Appearance")')
 }
 await settings();await a.click('.customize-chats')
 await a.click('[data-wall="Lagoon"]')
 await a.click('[aria-label="Received bubbles #bfdcff"]')
 await save(a)
 await settings();await a.click('.individual-chats')
 await a.fill('[aria-label="Search chats"]','Second')
 assert.equal(await a.locator('.style-chat-list .chat-row').count(),1)
 await a.click('.style-chat-list .chat-row')
 await a.waitForSelector('.style-scope')
 assert.ok((await a.innerText('.style-scope')).includes('Second Person'))
 await a.click('.reset-chat');await a.click('.cancel-chat')
 await a.locator('[data-tab="chats"]:visible').first().click()
 await open('Second Person');await checkStyle(a,'linear-gradient','#0d634e','#ffd881')
 await edit(a);await a.click('.reset-chat');await save(a)
 await checkStyle(a,'radial-gradient','','#bfdcff')
 await open('Third Person');await checkStyle(a,'data:image/jpeg','#30477a','#bfdcff')
 const thirdPhoto=await a.locator('#messages').evaluate(n=>n.style.backgroundImage)
 await open('Second Person');await edit(a)
 await a.setInputFiles('.chat-style input[type=file]:first-of-type','local/public/icon-192.png')
 await a.waitForSelector('[data-wall="Photo"][aria-pressed=true]')
 await save(a)
 await checkStyle(a,'data:image/jpeg','','#bfdcff')
 const secondPhoto=await a.locator('#messages').evaluate(n=>n.style.backgroundImage)
 assert.notEqual(thirdPhoto.split('base64,')[1],secondPhoto.split('base64,')[1])
 await a.evaluate(async()=>{
  const second=chats.find(c=>c.title==='Second Person'),third=chats.find(c=>c.title==='Third Person')
  await Promise.all([openChat(third.id),openChat(second.id),openChat(third.id)])
 })
 await checkStyle(a,'data:image/jpeg','#30477a','#bfdcff')
 assert.equal(await a.locator('#messages').evaluate(n=>n.style.backgroundImage),thirdPhoto)
 assert.deepEqual(errors,[])
 console.log('PASS two distinct conversations, photo and preset, reload, per-field inheritance, contact privacy, menu and search, reset and cancel')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

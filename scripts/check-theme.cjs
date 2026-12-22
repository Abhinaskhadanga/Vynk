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
 const black='rgb(0, 0, 0)'
 for(const p of [a,b]){
  const open=async()=>{await p.click('.setting:has-text("Appearance")'); await p.waitForSelector('.theme-option')}
  const pick=async key=>{await p.click('[data-theme="'+key+'"]');await p.waitForSelector('#dialog',{state:'hidden'})}
  const settings=async()=>p.locator('[data-tab="settings"]:visible').first().click()
  await settings();await open()
  assert.equal(await p.locator('.theme-option[aria-pressed=true]').getAttribute('data-theme'),'light')
  await pick('dark');await open();await pick('amoled')
  await open()
  assert.equal(await p.locator('.theme-option[aria-pressed=true]').getAttribute('data-theme'),'amoled')
  await p.reload();await p.waitForSelector('#app:visible')
  assert.equal(await p.evaluate(()=>localStorage.getItem('cc-theme')),'amoled')
  assert.equal(await p.evaluate(()=>document.querySelector('meta[name=theme-color]').content),'#000000')
  for(const sel of ['.app','.rail','.sidebar','.main','.messages']){
    const bg=await p.locator(sel).first().evaluate(el=>getComputedStyle(el).backgroundColor)
    assert.equal(bg,black,sel)
  }
 }
 const styles=async p=>{
  await p.locator('[data-tab="settings"]:visible').first().click()
  await p.click('.setting:has-text("Appearance")')
  await p.click('.customize-chats')
 }
 for(const p of [a,b]){
  await styles(p)
  await p.click('[data-wall="Lagoon"]')
  await p.click('.cancel-chat')
  assert.equal(await p.locator('#messages').evaluate(n=>n.style.background),'')
  await styles(p)
  await p.click('[data-wall="Dusk"]')
  if(p===a){
   await p.setInputFiles('.chat-style input[type=file]:first-of-type','local/public/icon-512.png')
   await p.waitForSelector('[data-wall="Photo"][aria-pressed=true]')
   await p.fill('.wall-dim input','45')
  }
  await p.click('[aria-label="Sent bubbles #30477a"]')
  await p.fill('[aria-label="Received bubbles custom colour"]','#ffc5d7')
  await p.click('.style-actions .primary')
  await p.reload();await p.waitForSelector('#app:visible')
  await p.locator('#list .chat-row').first().click()
  const wallpaper=await p.locator('#messages').evaluate(n=>getComputedStyle(n).backgroundImage)
  assert(wallpaper.includes(p===a?'data:image/jpeg':'linear-gradient'))
  if(p===a)assert(wallpaper.includes('0.45'))
  await p.fill('#message',p===a?'Hello from mobile':'Hello from desktop')
  await p.click('#compose .send')
 }
 for(const p of [a,b]){
  await p.waitForSelector('#messages .bubble:not(.mine)')
  await p.waitForSelector('#messages .bubble.mine')
  const check=async(sel,fill,ink)=>{
   const pair=await p.locator('#messages '+sel).first().evaluate(n=>[getComputedStyle(n).backgroundColor,getComputedStyle(n).color])
   assert.deepEqual(pair,[fill,ink])
  }
  await check('.bubble.mine','rgb(48, 71, 122)','rgb(255, 255, 255)')
  await check('.bubble:not(.mine)','rgb(255, 197, 215)','rgb(0, 0, 0)')
 }
 for(const mode of ['dark','amoled','light']){
  await b.locator('[data-tab="settings"]:visible').first().click()
  await b.click('.setting:has-text("Appearance")')
  await b.click('[data-theme="'+mode+'"]')
  await styles(b)
  assert.equal(await b.locator('.style-preview .bubble.mine').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(48, 71, 122)')
  await b.click('.cancel-chat')
 }
 await styles(b)
 await b.click('.reset-chat')
 await b.click('.style-actions .primary')
 await b.reload();await b.waitForSelector('#app:visible')
 assert.equal(await b.locator('#messages').evaluate(n=>n.style.background),'')
 assert.equal(await b.evaluate(()=>localStorage.getItem('cc-chat-style:'+user.id)),null)
 assert.deepEqual(errors,[])
 console.log('PASS wallpaper upload, dimming, presets, cancel, independent sent/received custom contrast, reload, three modes, reset and live chat')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

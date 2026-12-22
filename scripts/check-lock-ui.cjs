// Isolated Chromium test. Requests go only to an in-memory instance of the Worker.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const {database}=await import('./db.mjs'),{default:app}=await import('../dist/server/index.js')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']})
 try{
 const env=database(),base='https://connectchat.test'
 const context=await browser.newContext({viewport:{width:360,height:740},userAgent:process.env.TEST_APK?'Mozilla/5.0 Android ConnectChatAndroid/5.20.0 ConnectChatLock/1 ConnectChatPasskeys/1':undefined,serviceWorkers:'block'})
 const page=await context.newPage(),events=[]
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>events.push(e.message))
 const cdp=await context.newCDPSession(page)
 await cdp.send('WebAuthn.enable')
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:process.env.AUTH_TRANSPORT||'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 await context.route('**/*',async route=>{
  const req=route.request()
  if(!req.url().startsWith(base+'/')){events.push('external request');return route.abort()}
  const response=await app.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()||undefined}),env)
  let body=Buffer.from(await response.arrayBuffer())
  const path=new URL(req.url()).pathname
  if(process.env.TEST_APK && (path==='/'||/^\/[a-z0-9.-]+\.(js|css|html)$/.test(path))&&path!=='/sw.js'){
   body=execFileSync('unzip',['-p',process.env.TEST_APK,'assets'+(path==='/'?'/index.html':path)])
  }
  await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body})
 })
 const apk=!!process.env.TEST_APK
 let state='off',ops=[]
 page.on('dialog',async d=>{
  if(d.message()!=='ConnectChat.appLock'){events.push('unknown dialog');return d.dismiss()}
  const op=d.defaultValue()
  ops.push(op)
  if(op==='enable')state='on'
  if(op==='disable')state='off'
  await d.accept(op==='status'?state:'ok')
 })
 await page.addInitScript(()=>{
  const get=navigator.credentials.get.bind(navigator.credentials)
  navigator.credentials.get=opts=>sessionStorage.deny?Promise.reject(new DOMException('Cancelled','NotAllowedError')):get(opts)
 })
 await page.goto(base)
 await page.click('#signupTab')
 await page.fill('#authName','Example')
 await page.fill('#authHandle','lock_44')
 await page.fill('#authPassword','testFixture123')
 await page.click('#authSubmit')
 const settings=async()=>{
  await page.locator('[data-tab="settings"]:visible').first().click()
  await page.click('.setting:has-text("App Lock")')
 }
 await settings()
 if(!apk)await page.fill('.recovery input','testFixture123')
 await page.click('text=Turn on App Lock')
 await page.waitForSelector('text=App Lock is on')
 await page.evaluate(()=>sessionStorage.deny='1')
 await page.click('text=Lock now')
 const retry=async()=>{
  await page.waitForSelector('text=Still locked')
  assert.equal(await page.isVisible('#app'),false)
  await page.evaluate(()=>delete sessionStorage.deny)
  await page.click('text=Unlock Vynk')
  await page.waitForSelector('#app:visible')
 }
 if(!apk){
  await page.waitForSelector('text=Still locked')
  await page.reload()
  await retry()
  await page.evaluate(()=>{sessionStorage.deny='1';window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'))})
  await retry()
 }
 await settings()
 await page.click('text=Turn off App Lock')
 await page.waitForSelector('text=App Lock is off')
 if(apk)assert.deepEqual(ops,['status','enable','status','now','status','disable','status'])
 else{
  await page.click('text=Turn on App Lock')
  await page.waitForSelector('text=App Lock is on')
  await page.evaluate(()=>sessionStorage.deny='1')
  await page.click('text=Lock now')
  await page.click('text=Sign out instead')
  await page.waitForSelector('#auth:visible')
  assert.equal(await page.evaluate(()=>localStorage.getItem('cc-app-lock-v1')),null)
 }
 assert.deepEqual(events,[])
 console.log('PASS',apk?'APK controls with simulated bridge':'browser lock using virtual platform authenticator, cancellation, reload, background, retry, disable and logout')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

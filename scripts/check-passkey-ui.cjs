// Isolated Chromium test. Requests go only to an in-memory instance of the Worker.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const {database}=await import('./db.mjs'),{default:app}=await import('../dist/server/index.js')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']})
 try{
 const env=database(),base='https://connectchat.test'
 const context=await browser.newContext({viewport:{width:360,height:740},userAgent:'Mozilla/5.0 Android ConnectChatAndroid/5.20.0 ConnectChatPasskeys/1',serviceWorkers:'block'})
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
 try{
 await page.goto(base)
 await page.fill('#authName','Tester')
 await page.fill('#authHandle','test_passkey')
 await page.fill('#authPassword','testFixture123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 const settings=async()=>{
  await page.locator('[data-tab="settings"]:visible').first().click()
  await page.click('.setting:has-text("Account recovery")')
 }
 await settings()
 await page.click('text=Set up a passkey')
 await page.fill('.recovery input','testFixture123')
 await page.click('.recovery button:has-text("Continue")')
 await page.waitForSelector('text=Device registered')
 await settings()
 await page.click('text=Test passkey')
 await page.waitForSelector('text=Verification passed')
 await page.click('.recovery button:has-text("Done")')
 await page.click('.setting:has-text("Sign out")')
 await page.waitForSelector('#auth:visible')
 await page.goto(base+'/index.html#sign-in-passkey')
 await page.waitForSelector('#app:visible')
 await page.locator('[data-tab="settings"]:visible').first().click()
 await page.waitForSelector('text=@test_passkey')
 await page.click('.setting:has-text("Sign out")')
 await page.waitForSelector('#auth:visible')
 await cdp.send('Network.setUserAgentOverride',{userAgent:'Android ConnectChatAndroid/5.20.0'})
 await page.goto(base+'/index.html#sign-in-passkey')
 await page.waitForSelector('text=Passkeys are unavailable on this phone')
 await page.click('text=Use another method')
 await page.waitForSelector('text=Enter emergency code')
 assert.equal(context.pages().length,1)
 assert.equal(page.url(),base+'/')
 assert.deepEqual(events,[])
 console.log('PASS Chromium virtual passkey creation, device check, logout and direct sign-in without browser handoff')
 }catch(e){console.log(events,(await page.locator('body').innerText().catch(()=> 'unavailable')).slice(-400));throw e}
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,450));process.exitCode=1})

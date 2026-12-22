// Isolated Chromium test. Requests go only to an in-memory instance of the Worker.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const {database}=await import('./db.mjs'),{default:app}=await import('../dist/server/index.js')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']})
 try{
 const env=database(),base='https://connectchat.test'
 const context=await browser.newContext({viewport:{width:360,height:740},userAgent:process.env.TEST_APK?'Mozilla/5.0 Android ConnectChatAndroid/5.20.0 ConnectChatPasskeys/1':undefined,serviceWorkers:'block'})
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
 const android=!!process.env.TEST_APK
 const {generateKeyPairSync,sign}=require('node:crypto')
 const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 let mode='ok',requests=[]
 page.on('dialog',async d=>{
  if(d.message()!=='ConnectChat.biometric'){events.push('Unexpected prompt');return d.dismiss()}
  const request=JSON.parse(d.defaultValue());requests.push(request)
  if(mode==='cancel')return d.dismiss()
  const bytes=Buffer.from('ConnectChat recovery '+(mode==='wrong'?'wrong':request.challenge))
  await d.accept(JSON.stringify({signature:sign('sha256',bytes,keys.privateKey).toString('base64url'),publicKey:keys.publicKey.export({type:'spki',format:'der'}).toString('base64url')}))
 })
 try{
 const button='#quickLogin .quick-option:first-child'
 const logout=async()=>{
  await page.locator('[data-tab="settings"]:visible').first().click()
  await page.waitForSelector('text=@bio_43')
  await page.click('.setting:has-text("Sign out")')
  await page.waitForSelector(button+':visible')
 }
 await page.goto(base)
 await page.click('#loginTab')
 await page.waitForSelector(button)
 assert.equal(await page.innerText(button),'Fingerprint or face unlock')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await page.click(button)
 await page.waitForSelector('text=Sign in with your password or passkey first')
 await page.click('text=Use password')
 await page.click('#signupTab')
 assert.equal(await page.locator(button).isVisible(),false)
 await page.fill('#authName','Example')
 await page.fill('#authHandle','bio_43')
 await page.fill('#authPassword','testFixture123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 await page.locator('[data-tab="settings"]:visible').first().click()
 await page.click('.setting:has-text("Account recovery")')
 await page.click('text=Set up fingerprint or face unlock')
 await page.fill('.recovery input','testFixture123')
 await page.click('.recovery button:has-text("Continue")')
 await page.waitForSelector('text=Device registered')
 await logout()
 if(android){
  for(const error of ['cancel','wrong']){
   mode=error
   await page.click(button)
   await page.waitForSelector('.recovery .rec-error')
   assert.equal(await page.locator('#app').isVisible(),false)
   await page.click('text=Use password')
  }
  mode='ok'
  await page.goto(base+'/index.html#sign-in-biometric')
  await page.waitForSelector('#app:visible')
  await logout()
 }
 await page.click(button)
 await page.waitForSelector('#app:visible')
 await logout()
 if(android){
  assert.equal(requests.length,5)
  assert.ok(requests.slice(1).every(x=>x.login&&!x.enroll&&!x.test))
  assert.equal(new Set(requests.map(x=>x.challenge)).size,5)
 }
 assert.deepEqual(events,[])
 assert.equal(context.pages().length,1)
 console.log('PASS',android?'APK interface, simulated Android key, cancel, invalid signature, native launch and direct login':'Web login via virtual platform authenticator', 'and missing enrollment')
 }catch(e){console.error(events,(await page.locator('body').innerText().catch(()=> 'unavailable')).slice(-420));throw e}
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,480));process.exitCode=1})

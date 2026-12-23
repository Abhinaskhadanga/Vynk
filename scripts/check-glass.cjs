// Isolated Chromium test. Requests go only to an in-memory instance of the Worker.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const {database}=await import('./db.mjs'),{default:app}=await import('../dist/server/index.js')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu',...(process.env.SHARE_TEST?['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']:[])]})
 try{
 const language=process.env.INDIC
 const env=database(),base=process.env.SHARE_TEST?'http://127.0.0.1:'+(process.env.SHARE_PORT||38623):language?'http://127.0.0.1:38623':'https://connectchat.test'
 const context=await browser.newContext({hasTouch:!!(process.env.COMPOSER_TEST||process.env.GEN_TEST),viewport:process.env.GEN_TEST&&process.env.TEST_APK?{width:412,height:915}:{width:390,height:844},userAgent:process.env.MOCK_PROJECTION?'Android VynkScreen/1 ConnectChatAndroid/5.18.4':process.env.TEST_APK?'Mozilla/5.0 Android ConnectChatAndroid/5.18.4 VynkCalendar/1 ConnectChatLock/1 ConnectChatPasskeys/1':undefined,serviceWorkers:'block'})
 const page=await context.newPage(),events=[]
 page.setDefaultTimeout(process.env.COMPOSER_TEST?45000:24000)
 page.on('pageerror',e=>events.push(e.message))
 const cdp=await context.newCDPSession(page)
 await cdp.send('WebAuthn.enable')
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:process.env.AUTH_TRANSPORT||'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 const downloads=[]
 const localRoute=async route=>{
  const req=route.request()
  if(process.env.SHARE_TEST&&req.url()===base+"/audio.js")return route.continue()
  if(process.env.GEN_TEST&&/^https:\/\/(cdn\.jsdelivr\.net\/npm\/onnxruntime-web@1\.22\.0\/dist\/|huggingface\.co\/andraniksargsyan\/migan\/resolve\/406830d0fa60666da0071c342ad2fbc8f30c5c64\/)/.test(req.url())){
   const name=req.url().split('/').pop()
   assert(['ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','migan.onnx'].includes(name))
   assert.equal(req.method(),'GET')
   assert.equal(req.postData(),null)
   downloads.push(name)
   console.log('Local fixture',name)
   return route.fulfill({path:process.env.GEN_TEST+'/'+name,headers:{'access-control-allow-origin':'*'}})
  }
  if(language&&/^http:\/\/127[.]0[.]0[.]1:38623\/fixtures\//.test(req.url()))return route.continue()
  if(!req.url().startsWith(base+'/')){events.push('external request');return route.abort()}
  const response=await app.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()||undefined}),env)
  let body=Buffer.from(await response.arrayBuffer())
  const path=new URL(req.url()).pathname
  if(process.env.TEST_APK && (path==='/'||/^\/[a-z0-9.-]+\.(js|css|html|svg)$/.test(path))&&path!=='/sw.js'){
   body=execFileSync('unzip',['-p',process.env.TEST_APK,'assets'+(path==='/'?'/index.html':path)])
  }
  const headers=Object.fromEntries(response.headers)
  if(language&&path==='/indic-worker.js'){
   body=Buffer.from(body.toString().replace(/const (odia|hindi|runtime)='[^']+'/g,"const $1=self.location.origin+'/fixtures/'"))
   headers['content-security-policy']=headers['content-security-policy'].replace('connect-src ', "connect-src 'self' ")
  }
  await route.fulfill({status:response.status,headers,body})
 }
 await context.route('**/*',localRoute)
 const snap=async name=>{if(!process.env.SNAP)return;await page.waitForTimeout(100);await page.screenshot({path:'/tmp/'+name+'.png'})}
 await page.goto(base);await page.waitForFunction(()=>!!window.Glass); await page.waitForTimeout(550);await page.setViewportSize({width:1280,height:850});await snap('desk');await page.setViewportSize({width:390,height:844})
 if(process.env.ASR_DIR&&!language){
  const folder=process.env.ASR_DIR
  const fs=require('fs')
  page.on('console',msg=>{if(msg.type()==='error')console.log('browser error',msg.text().slice(0,200))})
  await context.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({path:folder+'/cdn.js',contentType:'application/javascript',headers:{'access-control-allow-origin':'*'}}))
  await context.route('https://ccoreilly.github.io/**',r=>r.fulfill({path:folder+'/en.tar.gz',contentType:'application/octet-stream',headers:{'access-control-allow-origin':'*'}}))
 }
 if(process.env.GEN_TEST&&process.env.TEST_APK){
  await page.getByText('AI device check',{exact:true}).click()
  await page.getByText('Run checks',{exact:true}).waitFor()
  assert.equal(downloads.length,0)
  await page.evaluate(()=>closeDialog())
  console.log('PASS Android sign-in screen check entry, no download before user starts')
 }
 await snap('login')
 await page.click('#loginTab')
 await page.fill('#authPassword','fixture')
 await page.click('.reveal')
 assert(await page.evaluate(()=>$('authPassword').type==='text'))
 await page.click('#signupTab')
 assert(await page.evaluate(()=>$('authPassword').type==='password'))
 await page.fill('#authName','Abhinas')
 await page.fill('#authHandle','abhinas_45')
 await page.fill('#authPassword','testFixture123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 await page.waitForTimeout(500)
 await snap('chats')
 const motion=await page.evaluate(async()=>{
  const frames=[],calls=[],tabs=['settings','updates','calls','groups','chats']
  const before=performance.now()
  let last=0
  for(const t of tabs){
   const s=performance.now()
   setTab(t)
   calls.push(+(performance.now()-s).toFixed(2))
   await new Promise(done=>{
    const draw=now=>{
     if(last)frames.push(now-last)
     last=now
     if(now-s>=340)done()
     else requestAnimationFrame(draw)
    }
    requestAnimationFrame(draw)
   })
  }
  frames.sort((a,b)=>a-b)
  return {samples:frames.length,medianMs:+frames[Math.floor(frames.length*.5)].toFixed(2),p95Ms:+frames[Math.floor(frames.length*.95)].toFixed(2),over50:frames.filter(x=>x>50).length,msByTab:calls,elapsed:Math.round(performance.now()-before)}
 })
 console.log('Headless tab rAF',motion)
 assert(motion.samples>0)
 // Scrub the real WAAPI transform on a simulated 120 Hz clock. This tests
 // interpolation and settling, not hardware presentation throughput.
 const interpolation=await page.evaluate(()=>{
  const element=$('list'),a=Glass.enter(element,0,0)
  a.pause()
  const end=a.effect.getTiming().duration,values=[]
  for(let frame=0;1000*frame/120<end;frame++){
   a.currentTime=frame*1000/120
   values.push(new DOMMatrix(getComputedStyle(element).transform).m42)
  }
  a.currentTime=end
  const final=new DOMMatrix(getComputedStyle(element).transform).m42
  a.cancel()
  return {samples:values.length,distinct:new Set(values).size,final}
 })
 assert(interpolation.distinct>30&&interpolation.final===0)
 console.log('PASS simulated 120 Hz interpolation',interpolation)
 await page.evaluate(()=>mediaSettings())
 await page.getByText('Check animation speed',{exact:true}).click()
 await page.waitForFunction(()=>document.querySelector('.frame-readout')?.textContent.includes('frames/s'))
 console.log('PASS',await page.locator('.frame-readout').innerText())
 await page.evaluate(()=>closeDialog())
 await page.setViewportSize({width:1260,height:810});await snap('glasshome')
 await page.setViewportSize({width:390,height:844})
 for(const t of ['settings','calls','updates','groups','chats']){
 await page.evaluate(t=>setTab(t),t)
 await page.waitForTimeout(380)
 await snap('view'+t)
 }
 await page.evaluate(()=>openSelfChat())
 await page.waitForTimeout(500)
 await page.fill('#message','Remember to send the trip photos tonight!')
 await page.click('.send')
 await page.waitForTimeout(700)
 await snap('self')
 await page.evaluate(()=>{
  const real=msgs
  msgs=Array.from({length:100},(_,i)=>({...real.at(-1),id:i+800,body:'Local test '+i}))
  renderChat(true)
  if($('messages').querySelectorAll('.bubble').length!==36)throw Error('initial page')
  $('messages').querySelector('button.day').click()
  if($('messages').querySelectorAll('.bubble').length!==84)throw Error('second page')
  $('messageQuery').value='Local test 0'
  renderChat(true)
  if(!$('messages').textContent.includes('Local test 0'))throw Error('off-page search')
  $('messageQuery').value='';msgs=real;renderChat(true)
 })
 console.log('PASS long chat, pagination and off-page search')
 await page.click('#chatMenu')
 await page.waitForTimeout(500)
 await snap('sheet')
 const head=page.locator('.dialog-top')
 const swipe=async dy=>{
  const b=await head.boundingBox()
  await page.mouse.move(b.x+b.width/2,b.y+8)
  await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+8+dy,{steps:6});await page.mouse.up()
  await page.waitForTimeout(460)
 }
 await swipe(21);assert(await page.evaluate(()=>$('dialog').open))
 await swipe(160);assert(!await page.evaluate(()=>$('dialog').open))
 console.log('PASS small drag returns, large drag dismisses')
 await page.evaluate(()=>{
  const photo=el('img');photo.id='photoTest';photo.src='/vynk-192.png'
  $('messages').append(photo)
 })
 await page.waitForFunction(()=>$('photoTest').naturalWidth>0)
 assert(await page.evaluate(()=>{
  const img=$('photoTest')
  ChatPhotos.viewer(img,{name:'Sample'})
  return $('dialog').classList.contains('photo-sheet')
 }))
 await page.waitForFunction(()=>document.querySelector('.photo-sheet img')?.naturalWidth===192)
 await page.waitForTimeout(460);await snap('photo')
 await page.click('#dialog .icon')
 await page.evaluate(()=>$('photoTest')?.remove())
 for(const width of [320,360,390,430,768,992,1280]){
  await page.setViewportSize({width,height:760})
  assert(await page.evaluate(()=>['#compose','.chat-head','#messages'].every(css=>{
   const e=document.querySelector(css);return e.scrollWidth<=e.clientWidth+2&&e.getBoundingClientRect().right<=innerWidth+1
  })), 'chat overflow '+width)
 }
 await page.setViewportSize({width:390,height:844})
 await page.click('#back')
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.waitForTimeout(500)
 assert(await page.evaluate(()=>{
  setTab('settings')
  openDialog('Reduced motion')
  const res=[$('dialog'),$('list')].every(n=>!n.getAnimations().length);closeDialog();return res
 }))
 console.log('PASS image viewer, chat widths and reduced motion')
 await page.evaluate(()=>applyAppearance('dark'));await snap('dark')
 await page.evaluate(()=>applyAppearance('amoled'));await snap('amoled')
 assert.deepEqual(events,[])
 console.log('PASS no browser exceptions')
 }finally{await browser.close()}
})()

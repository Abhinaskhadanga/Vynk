// Isolated Chromium test. Requests go only to an in-memory instance of the Worker.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const {database}=await import('./db.mjs'),{default:app}=await import('../dist/server/index.js')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu',...(process.env.SHARE_TEST?['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--autoplay-policy=no-user-gesture-required',process.env.MEDIA_BENCH?'--use-fake-device-for-media-stream=fps=60':'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']:[])]})
 try{
 const language=process.env.INDIC
 const env=database(),base=process.env.SHARE_TEST?'http://127.0.0.1:'+(process.env.SHARE_PORT||38623):language?'http://127.0.0.1:38623':'https://connectchat.test'
 const context=await browser.newContext({hasTouch:!!(process.env.COMPOSER_TEST||process.env.GEN_TEST),viewport:process.env.GEN_TEST&&process.env.TEST_APK?{width:412,height:915}:{width:360,height:740},userAgent:process.env.MOCK_PROJECTION?'Android VynkScreen/1 ConnectChatAndroid/5.20.0':process.env.TEST_APK?'Mozilla/5.0 Android ConnectChatAndroid/5.20.0 VynkCalendar/1 ConnectChatLock/1 ConnectChatPasskeys/1':undefined,serviceWorkers:'block'})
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
 if(!process.env.MEDIA_BENCH)await context.route('**/*',localRoute)
 const snap=async name=>{if(!process.env.SNAP)return;await page.waitForTimeout(100);await page.screenshot({path:'/tmp/'+name+'.png'})}
 await page.goto(base)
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
 await page.click('#signupTab')
 await page.fill('#authName','Abhinas')
 await page.fill('#authHandle','abhinas_45')
 await page.fill('#authPassword','testFixture123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 await page.route('**/api/ice',r=>r.fulfill({status:403,contentType:'text/html',body:'Access denied'}))
 const rejected=await page.evaluate(async()=>{
   try{await api('ice',{probe:true})}catch(e){return [e.status,e.message]}
 })
 assert.equal(rejected[0],403)
 assert.match(rejected[1],/access denied/)
 await page.unroute('**/api/ice')
 console.log('PASS non-JSON hosting 403 preserves HTTP status')
 await snap('home')
 await page.locator('[data-tab=settings]:visible').first().click()
 await snap('settings')
 await page.click('[data-tab=chats]:visible')
 await page.setViewportSize({width:1120,height:720})
 await snap('desk')
 await page.setViewportSize({width:320,height:640})
 for(const f of ['unread','archived','groups','all']){
  await page.click('[data-filter='+f+']')
  assert.match(await page.innerText('#list'),{unread:/No unread/,archived:/No archived/,groups:/Create a group/,all:/Invite a friend/}[f])
 }
 await page.fill('#search','no result')
 await page.click('text=Clear search')
 for(const tab of ['calls','updates','groups','chats']){
  await page.click('[data-tab='+tab+']')
  await snap(tab)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 if(process.env.SHARE_TEST){
  const b=await browser.newContext({userAgent:process.env.MOCK_PROJECTION?'Android VynkScreen/1 ConnectChatAndroid/5.20.0':undefined,viewport:{width:380,height:760},serviceWorkers:'block'})
  for(const ctx of [context,b])await ctx.grantPermissions(['microphone','camera'],{origin:base})
  if(!process.env.MEDIA_BENCH)await b.route('**/*',localRoute)
  const other=await b.newPage()
  for(const p of [page,other])p.on('pageerror',e=>console.log('error',e.message.slice(0,140)))
  await other.goto(base)
  await other.click('#signupTab')
  await other.fill('#authName','Ananya')
  await other.fill('#authHandle','ananya_45')
  await other.fill('#authPassword','testFixture234')
  await other.click('#authSubmit')
  await other.waitForFunction(()=>user&&!polling)
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=120
    canvas.getContext('2d').fillRect(0,0,120,120)
    await api('profile',{name:user.name,about:'',photo:canvas.toDataURL('image/jpeg').split(',')[1]})
    await sync();await openSelfChat()
  })
  await page.waitForFunction(()=>chat()?.people.length===1&&document.querySelector('#chatAvatar img')?.naturalWidth===120&&document.querySelector('#list .chat-row img')?.naturalWidth===120)
  console.log('PASS self photo, list and header')
  const uid=await other.evaluate(()=>user.id)
  await page.evaluate(async uid=>{const c=await api('chat',{people:[uid]});await openChat(c.id)},uid)
  await page.waitForFunction(()=>chat()?.other)
  for(const p of [page,other])await p.evaluate(route=>{
   localStorage.setItem('cc-route',route)
   const canvas=window.fixture=document.createElement('canvas')
   canvas.width=480;canvas.height=270
   setInterval(()=>{const g=canvas.getContext('2d');g.fillStyle='#ff0077';g.fillRect(0,0,480,270);g.fillStyle='white';g.fillText(Date.now(),30,50)},80)
   if(navigator.userAgent.includes('VynkScreen/1')){
    const capture=HTMLCanvasElement.prototype.captureStream,realFetch=window.fetch
    HTMLCanvasElement.prototype.captureStream=function(rate){return window.testCapture=capture.call(this,rate)}
    window.prompt=(msg,key)=>{
     if(msg!=='ConnectChat.screen')throw Error('unexpected prompt')
     if(key==='start')return window.fakeGrant=crypto.randomUUID()
     if(key!==window.fakeGrant)throw Error('wrong stop grant')
     window.fakeGrant=null
     return 'stopped'
    }
    window.fetch=async (path,opt)=>{
     if(path==='/screen-frame.jpg'){
      if(window.denyFrame){window.denyFrame=false;return new Response(null,{status:410})}
      if(!window.fakeGrant||opt.headers['X-Screen-Grant']!==window.fakeGrant)return new Response(null,{status:403})
      return new Response(await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg')))
     }
     if(path==='/api/media')await new Promise(done=>setTimeout(done,innerWidth===380?130:35))
     return realFetch(path,opt)
    }
   }
   navigator.mediaDevices.getDisplayMedia=async options=>{
    if(options.audio)throw Error('no audio')
    return window.testCapture=canvas.captureStream(10)
   }
   window.setInterval(()=>{if(call)sync()},450)
  },process.env.SHARE_TEST)
  for(const kind of process.env.MEDIA_BENCH?['video']:['voice','video']){
   console.log('calling',kind)
   await page.evaluate(k=>startCall(k),kind)
   await other.waitForSelector('#acceptCall:visible')
   await other.click('#acceptCall')
   for(const p of [page,other])await p.waitForFunction(()=>call?.started&&!$('shareScreen').hidden&&(call.relay||call.displayChannel?.readyState==='open'))
   console.log('connected',kind,await page.evaluate(()=>call.relay?'compat':call.pc.connectionState))
   for(const p of [page,other])assert(await p.evaluate(()=>call.fastMedia))
   if(process.env.MEDIA_BENCH){
    await require('./bench-call.cjs')(page,other)
    await page.click('#endCall');await other.waitForFunction(()=>!call)
    continue
   }
   if(process.env.REQUIRE_DIRECT)assert(!await page.evaluate(()=>!!call.relay))
   if(process.env.MOCK_PROJECTION){
    await page.evaluate(()=>window.denyFrame=true)
    await page.click('#shareScreen')
    await page.waitForFunction(()=>!window.denyFrame&&!window.fakeGrant&&!call.display&&!call.selecting)
    assert(!await other.evaluate(()=>!!call.remoteScreen))
    console.log('PASS picker cancellation',kind)
   }
   for(const [a,r] of [[page,other],[other,page]]){
    await a.click('#shareScreen')
    await r.waitForFunction(()=>call?.remoteScreen&&(call.relay?!relayScreen.hidden&&relayScreen.naturalWidth>0:$('remoteVideo').videoWidth===480))
    if(await a.evaluate(()=>call.relay)){
     await a.waitForFunction(()=>call.display?.confirmed&&shareNote.textContent.includes('Screen received'))
     if(process.env.MOCK_PROJECTION)assert(await a.evaluate(()=>!!call.display.jpeg&&!window.testCapture))
     assert(await a.evaluate(()=>call.shortPackets&&call.display.roundTrip>0&&statusLine.textContent.includes('Screen round trip')))
     console.log('PASS receiver confirmed',kind,await a.evaluate(()=>statusLine.textContent))
    }
    if(a===page){
     const zoom=r.locator('.screen-zoom')
     await zoom.click()
     await r.waitForFunction(()=>$('callOverlay').classList.contains('wide-share'))
     assert(await r.evaluate(()=>call.remoteScreen&&$('endCall').getBoundingClientRect().bottom<=innerHeight+1))
     if(process.env.SNAP)await r.screenshot({path:'/tmp/expanded-'+kind+'.png'})
     await zoom.click()
     await r.waitForFunction(()=>!$('callOverlay').classList.contains('wide-share'))
     console.log('PASS live resize and restore',kind)
    }
    assert(await a.evaluate(()=>$('callButtons').scrollWidth<=$('callButtons').clientWidth+1))
    assert(await a.evaluate(()=>call.stream.getAudioTracks()[0].readyState==='live'))
    if(process.env.MOCK_PROJECTION&&a===page){
     await a.evaluate(()=>{fixture.width=270;fixture.height=480})
     await r.waitForFunction(()=>relayScreen.naturalHeight>relayScreen.naturalWidth)
     await a.evaluate(()=>{fixture.width=480;fixture.height=270})
     await r.waitForFunction(()=>relayScreen.naturalWidth>relayScreen.naturalHeight)
     if(kind==='voice'){
      await r.evaluate(()=>{window.mediaFetch=window.fetch;window.fetch=(path,opt)=>path==='/api/media'?Promise.reject(Error('test outage')):mediaFetch(path,opt)})
      await r.waitForFunction(()=>relayScreen.hidden&&!relayScreen.hasAttribute('src')&&call.remoteScreen)
      await a.waitForFunction(()=>call.display&&!call.display.confirmed)
      assert(!await a.evaluate(()=>statusLine.textContent.includes('Screen round trip')))
      await r.evaluate(()=>window.fetch=window.mediaFetch)
      await r.waitForFunction(()=>!relayScreen.hidden&&relayScreen.naturalWidth>0)
      await a.waitForFunction(()=>call.display?.confirmed)
      console.log('PASS stale screen and receipt cleared and recovered')
     }
     await a.evaluate(()=>window.denyFrame=true)
     await a.waitForFunction(()=>!call.display&&!window.fakeGrant)
     console.log('PASS portrait, landscape, system stop',kind)
    }else await a.click('#shareScreen')
    await r.waitForFunction(()=>!call.remoteScreen)
    assert(!await a.evaluate(()=>statusLine.textContent.includes('Screen round trip')))
    assert(await a.evaluate(()=>!window.fakeGrant&&!call.display&&(window.testCapture?testCapture.getTracks()[0].readyState==='ended':call.relay)&&(call.relay||call.screenSender.track===(call.stream.getVideoTracks()[0]||null))))
   }
   console.log('PASS bidirectional screen, mic continuity and stop',kind)
   if(kind==='video'){await page.click('#shareScreen');await other.waitForFunction(()=>call?.remoteScreen)}
   await page.click('#endCall')
   await other.waitForFunction(()=>!call)
   if(kind==='video')assert(await page.evaluate(()=>!window.fakeGrant&&(!window.testCapture||testCapture.getTracks().every(t=>t.readyState==='ended'))))
  }
  await b.close()
  return
 }
 let cookie=''
 const friend=async(path,data)=>{
  const res=await app.fetch(new Request(base+'/api/'+path,{method:data?'POST':'GET',headers:{'content-type':'application/json',cookie},body:data?JSON.stringify(data):undefined}),env)
  assert.equal(res.status,200)
  if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
  return res.json()
 }
 await friend('signup',{handle:'ananya_45',name:'Ananya Mohanty',password:'testFixture234'})
 await page.click('.find-user')
 await page.fill('#dialog input','ananya_45')
 await page.click('text=Ananya Mohanty')
 await page.waitForFunction(()=>active&&chat()?.other?.handle==='ananya_45'&&!polling)
 const cid=(await friend('state')).chats[0].id
 assert.match(await page.evaluate(async cid=>{
  try{await api('message',{cid,body:'must never be sent'})}catch(e){return e.message}
 },cid),/register a device/)
 assert.equal((await friend('state?chat='+cid)).messages.length,0)
 const other=await page.evaluate(async()=>{
  const {device,jwk}=window.testReader=await CCrypto.identity('isolated-reader')
  return {device,jwk}
 })
 await friend('keys/register',other)
 if(process.env.CHAT_TEST){
  page.on('pageerror',e=>console.log(e.message))
  await page.evaluate(async()=>{await api('message',{cid:active,body:'check alert'})})
  const count=async()=> (await friend('ringing?messages=1')).messageId
  assert(await count()>0)
  await friend('chatpref',{key:'muted',value:true,cid})
  assert.equal(await count(),0)
  await friend('chatpref',{key:'muted',value:false,cid})
  assert(await count()>0)
  console.log('PASS unread and mute')
  await page.evaluate(()=>{
   Object.defineProperty(navigator,'userAgent',{configurable:true,value:navigator.userAgent+' VynkReadGate/1'})
   window.initialPrompt=window.prompt
   window.readGate='paused'
   window.prompt=(name,value)=>name==='ConnectChat.readReady'?window.readGate:window.initialPrompt(name,value)
  })
  const incoming=await friend('message',{cid,body:'background fixture'})
  await page.waitForFunction(()=>chat()?.unread>0&&!polling)
  const mine=()=>page.evaluate(async()=> (await api('ringing?messages=1')).messageId)
  assert.equal(await mine(),incoming.id)
  await page.evaluate(async()=>{window.readGate='ok';await sync()})
  await page.waitForFunction(()=>chat()?.unread===0&&!polling)
  assert.equal(await mine(),0)
  await page.evaluate(()=>{delete navigator.userAgent;window.prompt=window.initialPrompt})
  console.log('PASS simulated locked view leaves a message unread until unlock')
  await page.evaluate(()=>newConversation())
  await page.locator('#dialog').getByText('Message yourself',{exact:true}).click()
  await page.waitForFunction(()=>chat()?.people.length===1&&!polling)
  const self=await page.evaluate(()=>active)
  assert.equal((await friend('state')).chats.length,1)
  assert(await page.locator('#voiceCall').isHidden())
  await page.click('#chatMenu')
  await page.getByText('Disappearing messages · Off').click()
  await page.getByText('1 minute',{exact:true}).click()
  await page.waitForFunction(()=>chat().expiry===60)
  await page.fill('#message','Private note')
  await page.press('#message','Enter')
  await page.waitForFunction(()=>msgs.some(m=>m.body==='Private note'),null,{timeout:5000}).catch(async e=>{console.log(await page.innerText('#toast'));throw e})
  assert.equal(await page.evaluate(async()=> (await api('self-chat',{})).id),self)
  console.log('PASS self and timer')
  await page.evaluate(()=>{
   const c=document.createElement('canvas')
   navigator.mediaDevices.getUserMedia=async options=>{
    if(options.audio!==false||options.video.facingMode.ideal!=='environment')throw Error('wrong camera')
    window.streamMock=c.captureStream(10)
    setTimeout(()=>c.getContext('2d').fillRect(0,0,60,60),100)
    return streamMock
   }
  })
  assert(await page.evaluate(()=>$('compose').scrollWidth<=$('compose').clientWidth))
  await page.click('#instantPhoto')
  await page.waitForFunction(()=>document.querySelector('.studio video')?.videoWidth>0)
  await page.getByText('Capture & review',{exact:true}).click()
  await page.locator('.send-photo').click()
  await page.waitForFunction(()=>msgs.length===2&&!$('dialog').open)
  assert(await page.evaluate(()=>streamMock.getTracks().every(t=>t.readyState==='ended')))
  assert.equal((await friend('state')).chats.length,1)
  assert.deepEqual(events,[])
  console.log('PASS quick photo and stream cleanup')
  const denied=await app.fetch(new Request(base+'/api/keys?cid='+encodeURIComponent(self),{headers:{cookie}}),env)
  assert([403,404].includes(denied.status))
  const notes=env.DB.prepare('SELECT m.body,e.expires,m.created FROM messages m JOIN expiring e ON e.mid=m.id WHERE cid=?').bind(self).all().results
  assert.equal(notes.length,2)
  assert(notes.every(n=>/^CC[23]:/.test(n.body)&&Math.abs(n.expires-n.created-60000)<2000))
  env.DB.prepare('UPDATE expiring SET expires=1 WHERE mid IN (SELECT id FROM messages WHERE cid=?)').bind(self).run()
  await page.evaluate(()=>sync())
  await page.waitForFunction(()=>msgs.every(m=>m.deleted))
  assert.equal(env.DB.prepare('SELECT count(*) n FROM messages WHERE cid=? AND (deleted=0 OR length(body)>0 OR attachment IS NOT NULL)').bind(self).first().n,0)
  console.log('PASS non-member denied, encrypted storage, text and photo expiration')
  return
 }
 if(process.env.GEN_TEST){
  page.setDefaultTimeout(90000)
  const pick=text=>page.getByText(text,{exact:true}).last().click()
  assert.deepEqual(await page.evaluate(()=>['Can we meet tomorrow at 6pm?', 'धन्यवाद', 'ଫଟୋ ପଠାଅ', 'I am feeling sick'].map(t=>replyRanker(t)?.[0])),['6pm works for me','कोई बात नहीं','ଖୋଜିକି କହିବି',"I'm here for you"])
  const wire=await page.evaluate(()=>protect({cid:active,body:'Could we meet tomorrow at 6pm?'}))
  await friend('message',wire)
  await page.evaluate(()=>sync())
  await page.waitForFunction(()=>msgs.some(m=>m.body.includes('6pm')))
  await page.evaluate(()=>messageMenu(msgs.find(m=>m.body.includes('6pm'))))
  await pick('Smart replies')
  await pick('6pm works for me')
  assert.equal(await page.inputValue('#message'),'6pm works for me')
  assert.equal((await friend('state?chat='+cid)).messages.length,1)
  console.log('PASS English, Hindi, Odia and meeting time, editable reply, no automatic send')
  await page.click('#attach');await pick('Camera & stickers')
  const image=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512
   const c=canvas.getContext('2d');c.fillStyle='rgb(30,190,130)';c.fillRect(0,0,512,512);c.fillStyle='red';c.fillRect(243,243,26,26)
   return canvas.toDataURL().split(',')[1]
  })
  await page.setInputFiles('#dialog input[type=file]',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
  await pick('Generative erase')
  const canvas=page.locator('.fill-mask')
  const pixels=()=>page.locator('.studio canvas').first().evaluate(c=>[512,120].map(x=>[...c.getContext('2d').getImageData(x,512,1,1).data].slice(0,3)))
  const before=await pixels()
  assert.deepEqual(before,[[255,0,0],[30,190,130]])
  await pick('Generate fill')
  await page.getByText(/Select a smaller area/).waitFor()
  assert.equal(downloads.length,0)
  await page.evaluate(async()=>{
   const cache=await caches.open('vynk-fill-v1')
   await cache.put('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.js',new Response('corrupt fixture'))
  })
  await canvas.tap()
  await pick('Generate fill')
  await page.waitForFunction(()=>/Review the generated area|Could not generate|Editor unavailable|timed out/.test(document.querySelector('.studio').innerText),null,{timeout:260000})
  console.log(await page.locator('.studio [role=status]').allTextContents())
  const after=await pixels()
  console.log('before and after pixels',before,after)
  assert(after[0][1]>120&&after[0][0]<100)
  assert.deepEqual(after[1],before[1])
  assert.equal(downloads.length,4)
  assert.equal((await friend('state?chat='+cid)).messages.length,1)
  await pick('Undo fill')
  assert.deepEqual(await pixels(),before)
  await pick('Done')
  assert.equal(await page.inputValue('#message'),'6pm works for me')
  await page.evaluate(()=>closeDialog())
  assert.deepEqual(await page.evaluate(()=>['Don’t call me','Can we meet at 19:30?', 'Can we meet at 8:15 p.m.?','Can we meet at 7pm or 8pm?'].map(t=>replyChoices(t)[0])),['Understood','19:30 works for me','8:15 p.m. works for me','Let me check my schedule'])
  console.log('PASS no-call request, 24-hour times, punctuated times, conflicting times and corrupt cache recovery')
  await page.goto(base+'/#ai-check')
  await pick('Run checks')
  await page.getByText('Smart replies · Passed 4/4',{exact:true}).waitFor()
  await page.getByText('Generative erase · Passed',{exact:true}).waitFor({timeout:180000})
  assert.equal(downloads.length,4)
  console.log('PASS device check using cached model and no additional downloads')
  assert.deepEqual(events,[])
  console.log('PASS MI-GAN inference, unpainted pixels unchanged, undo, no upload and preserved draft')
  return
 }
 if(process.env.PLUS_TEST){
  page.setDefaultTimeout(40000)
  const pick=text=>page.getByText(text,{exact:true}).last().click()
  const close=()=>page.evaluate(()=>closeDialog())
  const me=await page.evaluate(()=>user.id)
  const wire=await page.evaluate(()=>protect({cid:active,body:'Can you call me?'}))
  await friend('message',wire)
  await page.evaluate(()=>sync())
  await page.waitForFunction(()=>msgs.some(m=>m.body==='Can you call me?'))
  await page.evaluate(()=>messageMenu(msgs.find(m=>m.body==='Can you call me?')))
  await pick('Smart replies')
  await pick("I'll call you later")
  assert.equal(await page.inputValue('#message'),"I'll call you later")
  assert.equal((await friend('state?chat='+cid)).messages.length,1)
  assert.deepEqual(await page.evaluate(()=>[replyChoices('धन्यवाद')[0],replyChoices('ନମସ୍କାର')[0]]),['कोई बात नहीं','ନମସ୍କାର 👋'])
  await page.fill('#message','')
  await page.evaluate(()=>{reply=null;renderReply()})
  console.log('PASS incoming encrypted message, editable replies and Hindi and Odia suggestions')
  await page.click('#attach');await pick('Camera & stickers')
  const image=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=200
   const c=canvas.getContext('2d');c.fillStyle='red';c.fillRect(0,0,100,200);c.fillStyle='blue';c.fillRect(100,0,100,200)
   return canvas.toDataURL().split(',')[1]
  })
  await page.setInputFiles('#dialog input[type=file]',{name:'training.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
  await pick('AI background')
  await page.selectOption('[aria-label="AI background"]',{label:'Mint'})
  const cv=page.locator('.studio canvas')
  await cv.scrollIntoViewIfNeeded()
  const width=await cv.evaluate(c=>c.clientWidth)
  for(const x of [.2,.8])await cv.click({position:{x:width*x,y:width*.5}})
  const pixels=()=>cv.evaluate(c=>[200,800].map(x=>[...c.getContext('2d').getImageData(x,500,1,1).data].slice(0,3)))
  assert.deepEqual(await pixels(),[[255,0,0],[145,234,208]])
  await pick('Undo')
  assert.deepEqual(await pixels(),[[255,0,0],[0,0,255]])
  await close()
  console.log('PASS guided foreground classification, recolour and undo')
  if(!process.env.TEST_APK){
   await page.evaluate(()=>transferPanel())
   await pick('Prepare transfer file')
   await page.fill('[placeholder="Backup password"]','fixture-phrase-987')
   await page.fill('[placeholder="Repeat backup password"]','fixture-phrase-987')
   const file=page.waitForEvent('download')
   await pick('Create encrypted file')
   const path=await (await file).path()
   const buf=require('fs').readFileSync(path)
   assert(!buf.includes('Can you call me?'))
   await close()
   const guest=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
   await guest.route('**/*',localRoute)
   const dest=await guest.newPage()
   dest.setDefaultTimeout(45000)
   dest.on('pageerror',e=>events.push(e.message))
   await dest.goto(base)
   await dest.waitForFunction(()=>typeof polling!=='undefined'&&!polling)
   await dest.click('#loginTab')
   await dest.fill('#authHandle','abhinas_45')
   await dest.fill('#authPassword','testFixture123')
   await dest.click('#authSubmit')
   await dest.waitForFunction(()=>document.querySelector('#authError').textContent||!document.getElementById('app').hidden);assert.equal(await dest.innerText('#authError'),'')
   await dest.waitForFunction(()=>!!ccIdentity)
   assert.notEqual(await dest.evaluate(()=>ccIdentity.device),await page.evaluate(()=>ccIdentity.device))
   await dest.evaluate(()=>transferPanel())
   await dest.getByText('Receive transfer file',{exact:true}).click()
   await dest.setInputFiles('#dialog input[type=file]',{name:'move.ccb',mimeType:'application/octet-stream',buffer:buf})
   await dest.fill('[placeholder="Backup password"]','fixture-phrase-987')
   await dest.getByText('Review backup',{exact:true}).click()
   await dest.getByText('Restore now',{exact:true}).click()
   await dest.getByText('Go to chats',{exact:true}).click()
   await dest.evaluate(cid=>openChat(cid),cid)
   await dest.waitForFunction(()=>document.querySelector('#messages').innerText.includes('Can you call me?'))
   await guest.close()
   console.log('PASS encrypted transfer to isolated browser with distinct key, review and restored chat')
  }
  await page.evaluate(()=>accountPanel())
  await page.fill('[placeholder="Second account username"]','ananya_45')
  await page.fill('[placeholder="Second account password"]','testFixture234')
  await pick('Add account')
  await pick('Switch to @ananya_45')
  await page.waitForFunction(()=>window.user?.handle==='ananya_45'||typeof user!=='undefined'&&user?.handle==='ananya_45')
  assert.notEqual(await page.evaluate(()=>user.id),me)
  await page.evaluate(()=>accountPanel())
  await pick('Switch to @abhinas_45')
  await page.waitForFunction(()=>typeof user!=='undefined'&&user?.handle==='abhinas_45')
  await page.evaluate(cid=>openChat(cid),cid)
  await page.waitForFunction(()=>msgs.some(m=>m.body==='Can you call me?'))
  await page.evaluate(()=>accountPanel())
  page.once('dialog',d=>d.accept())
  await pick('Remove second account')
  await page.waitForSelector('[placeholder="Second account username"]')
  console.log('PASS add, switch both ways, read original chat and remove secondary session')
  assert.deepEqual(events,[])
  return
 }
 if(process.env.SMART_TEST){
  const pick=text=>page.getByText(text,{exact:true}).last().click()
  await page.fill('#message','Keep me 😂')
  await pick('LOL 😂')
  await pick('Close')
  assert.equal(await page.inputValue('#message'),'Keep me 😂')
  await pick('LOL 😂')
  await pick('Send')
  await page.waitForSelector('img[alt="Text sticker"]')
  assert.equal(await page.inputValue('#message'),'Keep me ')
  assert.match((await friend('state?chat='+cid)).messages.at(-1).body,/^CC3:/)
  await page.fill('#message','')
  await page.click('#emoji')
  await page.locator('#emojiPanel button').first().click()
  await page.waitForSelector('.hint-chip')
  await page.click('[aria-label="Dismiss sticker suggestions"]')
  assert.equal(await page.locator('.hint-chip').first().isVisible(),false)
  console.log('PASS emoji typing, preview, cancel, encrypted sticker, draft preservation and dismissal')
  await page.evaluate(async()=>{
   const db=await Backup.dbOpen()
   const messages=[10,2000].map((size,i)=>({id:9900+i,time:Date.now()+i,from:'Test',mine:true,text:'Saved '+i,file:'local'+i+'.png',type:'image/png',media:new Blob([new Uint8Array(size)])}))
   const snap=await Timeline.prepare(db,user.id,{id:active,messages},()=>{})
   const tx=db.transaction('styles','readwrite')
   tx.objectStore('styles').put(snap,Timeline.storageKey(user.id,active))
   await new Promise(ok=>tx.oncomplete=ok)
   db.close()
  })
  const inspect=()=>page.evaluate(async()=>{
   const db=await Backup.dbOpen()
   try{return (await Timeline.read(db,user.id,active)).map(r=>[r.text,!!r.media])}finally{db.close()}
  })
  await page.click('#chatMenu')
  await pick('Manage storage')
  await page.waitForSelector('.storage-list label')
  assert.match(await page.locator('.storage-list label').first().innerText(),/local1/)
  await pick('Select all')
  await page.getByText(/^Review removal ·/).click()
  await pick('Cancel')
  assert.deepEqual(await inspect(),[['Saved 0',true],['Saved 1',true]])
  await page.locator('.storage-list input').first().check()
  await page.getByText(/^Review removal ·/).click()
  await pick('Remove from device')
  await page.waitForSelector('#dialog',{state:'hidden'})
  assert.deepEqual(await inspect(),[['Saved 0',true],['Saved 1',false]])
  assert.equal((await friend('state?chat='+cid)).messages.length,1)
  console.log('PASS size sort, cancel, selected cleanup and retained text, other attachment and server message')
  assert.deepEqual(events,[])
  return
 }
 if(process.env.GROUP_TEST){
  const pick=text=>page.getByText(text,{exact:true}).last().click()
  await page.fill('#message','draft')
  await page.click('#attach')
  await pick('Text stickers')
  await page.fill('#dialog input','Hello Vynk')
  await pick('Save')
  await pick('Close')
  await page.click('#attach')
  await pick('Text stickers')
  await pick('Hello Vynk')
  await pick('Send')
  await page.waitForSelector('img[alt="Text sticker"]')
  assert.equal(await page.inputValue('#message'),'draft')
  const read=async id=>(await friend('state?chat='+id)).messages.at(-1)
  assert.match((await read(cid)).body,/^CC3:/)
  console.log('PASS saved sticker, encrypted send and preserved draft')
  const gid=await page.evaluate(async()=>{
   const r=await api('chat',{kind:'group',title:'Vynk test',people:[chat().other.id]})
   await openChat(r.id)
   return r.id
  })
  await page.waitForFunction(()=>chat()?.kind==='group'&&!polling)
  await page.click('#chatMenu')
  await pick('My group tag')
  await page.fill('#dialog input','Captain')
  await pick('Save tag')
  await page.waitForFunction(()=>document.getElementById('chatSubtitle').innerText.includes('Captain'))
  const rooms=(await friend('state')).chats
  assert(rooms.find(c=>c.id===gid).people.some(p=>p.tag==='Captain'))
  assert(!rooms.find(c=>c.id===cid).people.some(p=>p.tag))
  assert(await page.evaluate(async cid=>{try{await api('group-tag',{cid,tag:'x'})}catch{return true}},cid))
  console.log('PASS tag visible to other member, direct chat isolated')
  await page.click('#chatMenu')
  await pick('Create event')
  await page.fill('#dialog input[placeholder="Event name"]','Team, game')
  await pick('Send invitation')
  await pick('Set reminder')
  if(process.env.TEST_APK){
   // Stand in for the Android calendar editor and check its input.
   await page.evaluate(()=>{
    const original=window.prompt
    window.prompt=(name,value)=>{
     if(name!=='ConnectChat.calendar')return original(name,value)
     window.calendarRequest=JSON.parse(value)
     return 'ok'
    }
   })
   await pick('Open calendar')
   const request=await page.evaluate(()=>window.calendarRequest)
   assert.equal(request.title,'Team, game')
   assert.equal(request.minutes,10)
   assert(request.start>Date.now())
   console.log('PASS simulated Android calendar handoff')
  }else{
   const getting=page.waitForEvent('download')
   await pick('Download calendar file')
   const ics=require('fs').readFileSync(await (await getting).path(),'utf8')
   assert(ics.includes('SUMMARY:Team\\, game')&&ics.includes('TRIGGER:-PT10M'))
   console.log('PASS escaped calendar download with alarm')
  }
  const invitation=await read(gid);assert.match(invitation.body,/^CC2:/);assert.match(await page.evaluate(m=>CCrypto.open(m.body,testReader,m.cid),invitation),/Team, game/)
  console.log('PASS recipient decrypted group invitation')
  assert.deepEqual(events,[])
  return
 }
 if(process.env.PHOTO_TEST){
  await page.click('#back')
  await page.click('[data-tab=settings]:visible')
  await page.locator('.setting').filter({hasText:'Profile'}).first().click()
  await page.setInputFiles('#photoPicker','local/public/icon-192.png')
  await page.waitForFunction(()=>document.querySelector('.photo-preview')?.naturalWidth>0)
  await page.getByText('Save changes',{exact:true}).click()
  await page.waitForFunction(()=>user.photo)
  assert((await friend('state')).chats[0].other.photo)
  await page.click('[data-tab=updates]:visible')
  await page.click('#newChat')
  await page.fill('[aria-label="Status text or caption"]','First photo')
  await page.setInputFiles('.status-editor input[type=file]',['local/public/icon-192.png','local/public/icon-512.png'])
  await page.locator('.media-strip button').last().click()
  await page.fill('[aria-label="Status text or caption"]','Second photo')
  await page.getByText('Post 2 updates',{exact:true}).click()
  await page.waitForFunction(()=>statuses.length===2)
  const posts=(await friend('state')).status
  assert.deepEqual(posts.map(x=>x.body).sort(),['First photo','Second photo'])
  assert(posts.every(x=>x.photo))
  assert.deepEqual(events,[])
  console.log('PASS profile upload, two-photo status, independent captions and visibility to chat partner')
  return
 }
 if(process.env.COMPOSER_TEST){
  await page.waitForSelector('#message:visible')
  const result=await page.evaluate(async()=>{
   const cid=active
   let resolveUpload,entered
   const wait=new Promise(done=>resolveUpload=done)
   const ready=new Promise(done=>entered=done)
   const original=api
   let caption
   api=async(path,data)=>{
    if(path==='message'){caption=data.body;entered();await wait;return {}}
    return original(path,data)
   }
   const type=value=>{$('message').value=value;$('message').oninput()}
   type('Original caption')
   const file=sendFile(new File(['x'],'example.txt',{type:'text/plain'}))
   type('Next draft')
   await ready
   resolveUpload()
   await file
   api=original
   return [caption,$('message').value,drafts.get(cid)]
  })
  console.log('Attachment capture and next draft',result)
  assert.deepEqual(result,['Original caption','Next draft','Next draft'])
  await page.evaluate(()=>{
   window.audioSession=new AudioContext()
   const tone=audioSession.createOscillator()
   const make=()=>{
    const dest=audioSession.createMediaStreamDestination()
    tone.connect(dest)
    window.inputStream=dest.stream
    return inputStream
   }
   tone.start()
   window.makeStream=make
   navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{window.allowMic=()=>resolve(make())})
  })
  await page.click('#record')
  await page.waitForFunction(()=>!!window.allowMic)
  await page.keyboard.press('Escape')
  await page.evaluate(()=>allowMic())
  await page.waitForFunction(()=>inputStream.getTracks().every(t=>t.readyState==='ended'))
  await page.evaluate(()=>navigator.mediaDevices.getUserMedia=async()=>makeStream())
  await page.click('#record')
  await page.getByRole('button',{name:'Discard recording'}).click()
  await page.waitForFunction(()=>inputStream.getTracks().every(t=>t.readyState==='ended'))
  assert.equal((await friend('state?chat='+cid)).messages.length,0)
  await page.click('#record')
  await page.waitForSelector('.voice-wave:visible')
  await page.waitForTimeout(700)
  await page.getByText('Pause recording',{exact:true}).click()
  assert(await page.evaluate(()=>!inputStream.getAudioTracks()[0].enabled))
  await page.waitForTimeout(300)
  const frozen=await page.innerText('.voice-time')
  await page.waitForTimeout(1100)
  assert.equal(await page.innerText('.voice-time'),frozen)
  await page.getByText('Resume recording',{exact:true}).click()
  assert(await page.evaluate(()=>inputStream.getAudioTracks()[0].enabled))
  await page.waitForTimeout(1300)
  await page.getByRole('button',{name:'Stop recording'}).click()
  console.log('PASS input meter, pause, microphone mute, frozen timer, resume')
  await page.waitForSelector('#dialog audio[controls]')
  await snap('voice68')
  assert(await page.evaluate(()=>inputStream.getTracks().every(t=>t.readyState==='ended')))
  assert.equal((await friend('state?chat='+cid)).messages.length,0)
  await page.getByRole('button',{name:'Send voice message'}).click()
  await page.waitForSelector('#messages audio')
  assert.equal(await page.inputValue('#message'),'Next draft')
  const sent=(await friend('state?chat='+cid)).messages
  assert.equal(sent.length,1)
  assert.match(sent[0].body,/^CC3:/)
  await page.waitForFunction(()=>document.querySelector('#messages audio')?.src)
  for(const n of [1.5,2,1]){
   await page.click('.voice-speed')
   assert.equal(await page.evaluate(()=>document.querySelector('#messages audio').playbackRate),n)
  }
  await page.evaluate(()=>document.querySelector('#messages audio').play())
  await page.waitForFunction(()=>document.querySelector('#messages audio').currentTime>.4)
  await page.evaluate(()=>document.querySelector('#messages audio').pause())
  await page.locator('#messages .bubble .meta').first().dblclick({position:{x:5,y:6}})
  await page.locator('.quick-emoji').getByText('🔥',{exact:true}).click()
  await page.waitForSelector('.reaction')
  assert.equal((await friend('state?chat='+cid)).messages[0].reactions[0].emoji,'🔥')
  await page.waitForFunction(()=>document.querySelector('#messages audio')?.src)
  await page.evaluate(()=>document.querySelector('#messages audio').load())
  await page.waitForFunction(()=>document.querySelector('#messages audio').currentTime>.25)
  const target=await page.locator('#messages .bubble .meta').first().boundingBox()
  for(let j=0;j<2;j++){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x+5,y:target.y+6}]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await page.waitForTimeout(400);await page.waitForSelector('.quick-emoji',{timeout:9000})
  assert.equal(await page.locator('.quick-emoji').first().innerText(),'🔥')
  await page.getByRole('button',{name:'Remove reaction'}).click()
  await page.waitForSelector('.reaction',{state:'detached'})
  assert.equal((await friend('state?chat='+cid)).messages[0].reactions.length,0)
  console.log('PASS touch double tap, recent emoji first and removal')
  console.log('PASS speed, playback position after player replacement, double-click reaction')
  await page.click('#chatMenu')
  await page.getByText('① View once',{exact:true}).click()
  await page.getByRole('button',{name:'Record voice once'}).click()
  await page.waitForSelector('.voice-time.live')
  await page.waitForTimeout(600)
  await page.getByRole('button',{name:'Stop recording'}).click()
  await page.getByRole('button',{name:'Send for one listen'}).click()
  await page.waitForSelector('.once-chip:disabled')
  assert.equal(await page.locator('.voice-speed').count(),1)
  const one=(await friend('state?chat='+cid)).messages.at(-1)
  assert.equal(one.onceKind,'audio')
  assert.match(one.body,/^CC3:/)
  await context.setOffline(true)
  await page.waitForSelector('.connection-bar:visible')
  await page.click('#compose .send')
  assert.equal(await page.inputValue('#message'),'Next draft')
  await context.setOffline(false)
  await page.waitForSelector('.connection-bar:visible',{state:'hidden'})
  await page.waitForFunction(()=>!offlineText.size&&!sendingText.size&&!$('message').value)
  const afterReconnect=(await friend('state?chat='+cid)).messages
  assert.equal(afterReconnect.length,3)
  assert.equal(await page.evaluate(m=>CCrypto.open(m.body,testReader,m.cid),afterReconnect.at(-1)),'Next draft')
  console.log('PASS one-listen audio, queued draft delivered exactly once on reconnect')
  await page.waitForSelector('.voice-track:visible',{timeout:12000})
  assert.equal(await page.locator('.voice-track').count(),1)
  await page.evaluate(async()=>{
   const audio=document.querySelector('#messages audio')
   audio.load()
   await audio.play()
   audio.currentTime=0
   audio.playbackRate=.5
   $('back').click()
  })
  await page.waitForSelector('.voice-dock audio',{timeout:5000})
  await page.waitForFunction(()=>document.querySelector('.voice-dock audio')?.currentTime>.15,null,{timeout:6000})
  assert(await page.evaluate(()=>document.querySelector('.voice-dock').getBoundingClientRect().bottom<=document.querySelector('.app').getBoundingClientRect().top))
  await page.getByRole('button',{name:'Close voice player'}).click()
  assert.equal(await page.locator('.voice-dock').count(),0)
  await page.evaluate(cid=>openChat(cid),cid)
  await page.waitForSelector('.voice-track:visible')
  await page.focus('.voice-track')
  await page.keyboard.press('End')
  await page.waitForFunction(()=>document.querySelector('#messages audio')?.currentTime>.5)
  console.log('PASS full waveform, seek, out-of-chat playback, close and listen-once isolation')
  await page.fill("#message","Unsent sticker draft")
  const studio=async()=>{
   await page.click('#attach')
   await page.getByText('Camera & stickers',{exact:true}).click()
  }
  await studio()
  await page.evaluate(()=>{
   navigator.mediaDevices.getUserMedia=async()=>{throw Error('permission denied')}
  })
  await page.getByText('Open camera',{exact:true}).click()
  await page.getByText(/Camera unavailable/).waitFor({timeout:6000})
  await page.evaluate(()=>{
   window.cameraMock=document.createElement('canvas')
   cameraMock.width=cameraMock.height=200
   const c=cameraMock.getContext('2d')
   navigator.mediaDevices.getUserMedia=async options=>{
    if(options.audio!==false)throw Error('audio requested')
    window.streamMock=cameraMock.captureStream(10)
    setTimeout(()=>{c.fillStyle='#ff2010';c.fillRect(0,0,200,200)},90)
    return streamMock
   }
  })
  await page.getByText('Open camera',{exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.studio video').videoWidth>0)
  await page.waitForTimeout(400)
  await page.getByText('Capture',{exact:true}).click()
  await page.waitForSelector('.studio canvas:visible',{timeout:6000})
  assert(await page.evaluate(()=>streamMock.getTracks().every(t=>t.readyState==='ended')))
  await page.getByLabel('Sticker shape').selectOption('heart')
  await page.getByLabel('Camera effect').selectOption('Mono')
  await page.getByLabel('Sticker text').fill('Hello')
  const pixels=await page.evaluate(()=>{
   const c=document.querySelector('.studio canvas').getContext('2d')
   return [...c.getImageData(256,256,1,1).data,c.getImageData(0,0,1,1).data[3]]
  })
  assert(pixels[0]>0&&pixels[0]===pixels[1]&&pixels[2]===pixels[1]&&pixels[3]===255&&pixels[4]===0,JSON.stringify(pixels))
  await page.getByText('Send sticker',{exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.v-sticker')?.naturalWidth===512,null,{timeout:12000})
  assert.equal(await page.inputValue('#message'),'Unsent sticker draft')
  const sticker=(await friend('state?chat='+cid)).messages.at(-1)
  assert.match(sticker.body,/^CC3:/)
  await studio()
  const data=await page.evaluate(()=>cameraMock.toDataURL().split(',')[1])
  await page.locator('.studio input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
  await page.waitForSelector('.studio canvas:visible')
  await page.getByLabel('Sticker shape').selectOption('photo')
  await page.getByLabel('Camera effect').selectOption('Warm')
  await page.getByText('Review photo',{exact:true}).click()
  await page.getByText('Send photo',{exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#messages img[alt="Vynk-photo.jpg"]')?.naturalWidth===1024,null,{timeout:12000})
  console.log('PASS denied permission, camera capture, track release, filter, transparent sticker, encryption, draft, gallery photo')
  await page.evaluate(()=>audioSession.close())
  assert.deepEqual(events,[])
  console.log('PASS draft isolation, delayed microphone permission, discard, stop, preview and encrypted send')
  return
 }
 if(process.env.ASR_DIR){
  const data=require('fs').readFileSync(process.env.ASR_DIR+'/'+(language||'test')+'.wav').toString('base64')
  const sealed=await page.evaluate(async ({data,cid})=>protect({cid,attachment:{name:'voice.wav',mime:'audio/wav',data}}),{data,cid})
  await friend('message',sealed)
  await page.click('.transcribe')
  if(language)await page.selectOption('.speech-select',language)
  await page.click('#dialogContent .primary')
  await page.waitForFunction(()=>!document.querySelector('.speech-select').disabled,null,{timeout:160000})
  const text=await page.innerText('.speech-result')
  assert.match(text,language==='or'?/ଘଟଣାଗୁଡ଼ିକ/:language==='hi'?/अस्थिर केंद्रक/:/zero/,text)
  console.log('PASS encrypted voice transcript',text)
  return
 }
 await page.fill('#message','Are you free for a call this evening?')
 await page.click('#compose .send')
 await page.waitForSelector('#messages .bubble')
 const wire=(await friend('state?chat='+cid)).messages[0]
 assert.match(wire.body,/^CC2:/)
 assert(!wire.body.includes('free for a call'))
 assert.match(await page.evaluate(m=>CCrypto.open(m.body,testReader,m.cid),wire),/free for a call/)
 if(process.env.SYNC_TEST){
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
  await page.evaluate(async data=>sendFile(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'older.png',{type:'image/png'})),png)
  await page.locator('.photo-quality').getByText('HD',{exact:true}).click()
  await page.locator('.send-photo').click()
  await page.locator('#dialog').waitFor({state:'hidden'})
  await friend('message',{cid,onceKind:'image',...await page.evaluate(async({cid,png})=>protect({cid,attachment:{name:'private.png',mime:'image/png',data:png}}),{cid,png})})
  const laptop=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'})
  const desk=await laptop.newPage()
  desk.setDefaultTimeout(14000)
  desk.on('pageerror',e=>events.push(e.message))
  let scripts=0,styles=0
  await laptop.route('**/*',async route=>{
   const req=route.request()
  if(process.env.SHARE_TEST&&req.url()===base+"/audio.js")return route.continue()
   if(!req.url().startsWith(base+'/'))return route.abort()
   const response=await app.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()||undefined}),env)
   if(req.url().includes('/shell-')){
    assert.match(response.headers.get('cache-control'),/immutable/)
    if(req.url().endsWith('.js'))scripts++
    if(req.url().endsWith('.css'))styles++
   }
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())})
  })
  await desk.goto(base)
  await desk.click('#loginTab')
  await desk.fill('#authHandle','abhinas_45')
  await desk.fill('#authPassword','testFixture123')
  await desk.click('#authSubmit')
  await desk.waitForSelector('#app:visible')
  assert.equal(scripts,1);assert.equal(styles,1)
  assert.notEqual(await page.evaluate(()=>ccIdentity.device),await desk.evaluate(()=>ccIdentity.device))
  await desk.click('#list .chat-row')
  await desk.waitForFunction(()=>msgs.some(m=>Timeline.unavailable(m)))
  const target=await desk.evaluate(()=>ccIdentity.device)
  await desk.click('[data-tab=settings]:visible')
  await desk.getByText('Linked devices',{exact:true}).click()
  const code=await desk.innerText('.device-code')
  await page.click('#back')
  await page.click('[data-tab=settings]:visible')
  await page.getByText('Linked devices',{exact:true}).click()
  await page.fill('.device-target','0000 0000 0000')
  await page.getByText('Send older chats',{exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.history-progress').innerText.includes('not found'))
  await page.fill('.device-target',code)
  await page.getByText('Send older chats',{exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.history-progress').innerText.includes('Finished'))
  assert.match(await page.innerText('.history-progress'),/2 new copies/)
  const transferred=env.DB.prepare('SELECT payload FROM device_history').bind().all().results
  assert.equal(transferred.length,2)
  assert(!JSON.stringify(transferred).includes('free for a call'))
  assert(!(await friend('state?chat='+cid+'&device='+target)).messages.some(m=>m.linked))
  for(const p of [desk,page]){
   await p.click('#dialog .dialog-top button')
   await p.click('[data-tab=chats]:visible')
   await p.click('#list .chat-row')
   await p.waitForFunction(()=>document.querySelector('#messages img[alt="older.png"]')?.naturalWidth===1)
   assert.match(await p.innerText('#messages'),/free for a call/)
  }
  await desk.evaluate(cid=>collection("media",cid),cid)
  await desk.waitForFunction(()=>document.querySelector("#dialog img")?.naturalWidth===1)
  await desk.click("#dialog .dialog-top button")
  for(const [a,b,value] of [[page,desk,'mobile to laptop'],[desk,page,'laptop to mobile']]){
   await a.fill('#message',value);await a.click('#compose .send')
   await b.waitForFunction(value=>document.getElementById('messages').textContent.includes(value),value)
  }
  await desk.reload();await desk.click('#list .chat-row')
  await desk.waitForFunction(()=>document.getElementById('messages').textContent.includes('free for a call'))
  await page.evaluate(mid=>api('action',{mid,action:'delete'}),wire.id)
  await desk.waitForFunction(()=>!document.getElementById('messages').textContent.includes('free for a call'))
  assert.equal(env.DB.prepare('SELECT payload FROM device_history').bind().all().results.length,1)
  assert.deepEqual(events,[])
  console.log('PASS same-account sign-in, wrong code rejection, encrypted text and image transfer, view-once exclusion, account isolation, bidirectional messaging, reload, deletion and cached startup assets')
  return
 }
 await page.click('#messages .mine .msgmenu')
 await page.getByText('Pin message',{exact:true}).click()
 await page.getByText('7 days',{exact:true}).click()
 await page.waitForSelector('.pin-open')
 assert.match(await page.innerText('.pin-open'),/free for a call/)
 assert.equal((await friend('state?chat='+cid)).pins[0].body,wire.body)
 await page.click('.pin-open')
 await page.getByText('Show in chat',{exact:true}).click()
 await page.click('.pin-open')
 await page.getByText('Unpin',{exact:true}).click()
 await page.waitForSelector('.pin-open',{state:'detached'})
 console.log('PASS encrypted pin, jump and unpin')
 await page.click('#findMessage')
 await page.click('.date-button')
 await page.getByText('Find messages',{exact:true}).click()
 await page.waitForSelector('.day-result')
 assert.match(await page.innerText('.day-result'),/free for a call/)
 await page.click('.day-result')
 await page.click('#closeSearch')
 console.log('PASS date search with encrypted message')
 await page.evaluate(()=>{
  window.testTracks=[]
  navigator.mediaDevices.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240
   const ctx=canvas.getContext('2d')
   const audio=new AudioContext(),dest=audio.createMediaStreamDestination(),tone=audio.createOscillator()
   tone.connect(dest);tone.start()
   const stream=canvas.captureStream(15)
   stream.addTrack(dest.stream.getAudioTracks()[0])
   testTracks.push(...stream.getTracks())
   const clock=setInterval(()=>{ctx.fillStyle='#009876';ctx.fillRect(0,0,320,240);ctx.fillStyle='#fff';ctx.fillText(Date.now(),20,60)
    if(stream.getVideoTracks()[0].readyState==='ended'){clearInterval(clock);audio.close()}},60)
   return stream
  }
 })
 await page.click('#chatMenu')
 await page.getByText('Video message',{exact:true}).click()
 await page.getByText('Start recording',{exact:true}).click()
 await page.waitForFunction(()=>document.querySelector('.note-preview').videoWidth>0)
 await page.waitForTimeout(700)
 await page.getByText('Stop recording',{exact:true}).click()
 await page.waitForSelector('.note-preview[controls]')
 assert(await page.evaluate(()=>testTracks.every(t=>t.readyState==='ended')))
 await page.getByText('Send video',{exact:true}).click()
 await page.waitForSelector('#messages .mine video')
 assert.match((await friend('state?chat='+cid)).messages.at(-1).body,/^CC3:/)
 console.log('PASS video capture, release, preview and encrypted send')
 const replyBody=await page.evaluate(async cid=>CCrypto.seal('Yes, is 7 good for you?',await api('keys?cid='+cid),cid),cid)
 await friend('message',{cid,body:replyBody})
 await page.waitForSelector('#messages .bubble:not(.mine)')
 assert.match(await page.innerText('#messages'),/7 good/)
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
 await page.click('#chatMenu')
 await page.getByText('① View once',{exact:true}).click()
 await page.locator('#dialog input[type=file]').setInputFiles({name:'once.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
 await page.getByText('Send for one view',{exact:true}).click()
 await page.waitForSelector('.once-chip:disabled')
 const once=(await friend('state?chat='+cid)).messages.at(-1)
 assert.equal(once.onceKind,'image')
 assert.match(once.body,/^CC3:/)
 await friend('message',{cid,onceKind:'image',...await page.evaluate(async({cid,png})=>protect({cid,attachment:{name:'test.png',mime:'image/png',data:png}}),{cid,png})})
 await page.click('.once-chip:enabled')
 await page.getByText('Open now',{exact:true}).click()
 await page.waitForFunction(()=>document.querySelector('.once-media')?.naturalWidth===1)
 await page.keyboard.press('Escape')
 await page.waitForSelector('.once-media',{state:'detached'})
 await page.waitForFunction(()=>document.querySelectorAll('.once-chip:disabled').length===2)
 console.log('PASS encrypted one-time send, render, dismiss and lockout')
 await page.evaluate(async data=>sendFile(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'secret.png',{type:'image/png'})),png)
 await page.locator('.photo-quality').getByText('HD',{exact:true}).click()
 await page.locator('.send-photo').click()
 await page.locator('#dialog').waitFor({state:'hidden'})
 const media=(await friend('state?chat='+cid)).messages.at(-1)
 assert.equal(media.name,'encrypted.bin')
 assert(!JSON.stringify(media).includes('secret.png'))
 await page.waitForFunction(()=>document.querySelector('#messages img[alt="secret.png"]')?.naturalWidth===1)
 assert.equal(await page.evaluate(async m=>{
  const payload=JSON.parse(await CCrypto.open('CC2:'+m.body.slice(4),testReader,m.cid+':structured'))
  const data=await (await fetch('/api/attachment/'+m.id)).arrayBuffer()
  const clear=await CCrypto.unpack(data,payload.file,m.cid,'image/png')
  new Uint8Array(data)[0]^=1
  try{await CCrypto.unpack(data,payload.file,m.cid,'image/png');return 'accepted corrupted bytes'}catch{}
  return btoa(String.fromCharCode(...new Uint8Array(await clear.arrayBuffer())))
 },media),png)
 assert(await page.evaluate(m=>{
  const restored=Timeline.merge([{...m,encrypted:true,kind:'text',body:'[Encrypted message unavailable on this device]'}],[{id:m.id,time:m.created,text:'Restored caption',media:new Blob(['photo']),type:'image/png',file:'secret.png'}],user.id,m.cid)[0]
  return restored.recovered&&restored.kind==='image'&&restored.fallback.file==='secret.png'
 },media))
 console.log('PASS restored media matches encrypted history')
 console.log('PASS missing keys block delivery, two device identities decrypt, media name hidden, modified file rejected')
 await snap('chat')
 for(const width of [320,360,414,768,1280]){
  await page.setViewportSize({width,height:680})
  assert(await page.evaluate(()=>document.querySelector('.send').getBoundingClientRect().right<=innerWidth+1))
 }
 await page.setViewportSize({width:360,height:740})
 const clickDialog=text=>page.locator('#dialog').getByText(text,{exact:true}).click()
 await page.click('#chatMenu')
 await clickDialog('Add to favorites')
 await page.waitForSelector('#dialog',{state:'hidden'})
 await page.click('#chatMenu')
 await clickDialog('Create poll')
 await page.getByPlaceholder('Question',{exact:true}).fill('Which day?')
 await page.getByPlaceholder('Option 1').fill('Friday')
 await page.getByPlaceholder('Option 2').fill('Saturday')
 await clickDialog('Send poll')
 await page.click('.poll-choice')
 await page.waitForSelector('.poll-choice[aria-pressed=true]')
 const result=(await friend('state?chat='+cid)).messages.at(-1)
 assert(!JSON.stringify(result).includes("Friday"))
 assert.deepEqual(result.poll.votes[0].choices,[0])
 await friend('vote',{mid:result.id,choices:[1]})
 await page.getByText('View votes (2)').click()
 await page.locator('#dialog').getByText('Ananya Mohanty').waitFor()
 await page.click('#dialog .dialog-top button')
 await page.evaluate(()=>applyAppearance('amoled'))
 await snap('black')
 await page.emulateMedia({reducedMotion:'reduce'})
 const stability=await page.evaluate(()=>{
  const saved=msgs,priorLimit=renderLimit,video=thread.querySelector('video'),now=Date.now()
  // Keep the existing video and all synthetic rows inside the visible window.
  renderLimit=older.length+saved.length+81
  const make=i=>({id:'qa-'+i,created:now+i,sender:user.id,body:'Test message '+i,kind:'text',reactions:[]})
  msgs=[...saved,...Array.from({length:80},(_,i)=>make(i))]
  renderChat()
  thread.scrollTop=thread.scrollHeight/2
  trackEnd()
  const middle=thread.querySelector('[data-message-id="qa-40"]')
  const before=middle.getBoundingClientRect().top
  const old=new Set(thread.querySelectorAll('.bubble'))
  msgs=[...msgs.map(m=>({...m,read:true})),make(80)]
  renderChat()
  const retained=[...thread.querySelectorAll('.bubble')].filter(node=>old.has(node)).length
  const results=[retained===old.size,!!video&&video===thread.querySelector('video'),
   Math.abs(middle.getBoundingClientRect().top-before)<1,!latest.hidden,!!middle.querySelector('.read')]
  latest.click()
  results.push(nearEnd())
  msgs=saved;renderLimit=priorLimit
  renderChat()
  return results
 })
 assert.deepEqual(stability,[true,true,true,true,true,true])
 console.log('PASS message reuse, stable video and scroll position, read receipts and reduced-motion jump')
 await page.emulateMedia({reducedMotion:'no-preference'})
 assert(await page.evaluate(()=>appBack()))
 await page.waitForSelector('#list .unread',{state:'hidden'})
 await page.click('[data-filter=favorites]')
 assert.match(await page.innerText('#list'),/Ananya Mohanty/)
 await page.getByText('+ List',{exact:true}).click()
 await page.getByPlaceholder('List name').fill('Weekends')
 await page.check('#dialog input[type=checkbox]')
 await clickDialog('Save list')
 await page.getByText('Weekends',{exact:true}).click()
 assert.match(await page.innerText('#list'),/Ananya Mohanty/)
 await page.click('#list >> text=Edit list')
 await clickDialog('Delete list')
 await clickDialog('Delete list')
 await page.waitForSelector('#dialog',{state:'hidden'})
 assert.equal(await page.getByText('Weekends',{exact:true}).count(),0)
 await page.click('[data-tab=calls]')
 assert.match(await page.innerText('#list'),/Voice or video call/)
 await page.click('[data-tab=chats]')
 await snap('inbox')
 await page.click('[data-tab=settings]')
 await snap('darkset')
 assert.deepEqual(events,[])
 console.log('PASS mobile navigation, empty filters, search, direct chat and replies, desktop, AMOLED and narrow layout')
 }finally{await browser.close()}
})()

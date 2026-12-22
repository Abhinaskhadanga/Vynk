const assert=require('node:assert/strict'),{chromium}=require('playwright')
;(async()=>{
 const app=(await import('../dist/server/index.js')).default,entry=(await import('../public-link/entry.mjs')).default
 const env=(await import('./db.mjs')).database()
 const old='connectchat-akh-7ed05.prajwal-9637.chatgpt.site',alias='vynk.prajwal-9637.chatgpt.site'
 // Optional upgrade check uses the packaged WebView assets in the same browser profile.
 const previous=process.env.PREVIOUS_APK, next=process.env.TEST_APK
 assert.equal(!!previous,!!next)
 const loaded=new Set()
 let installed=previous
 const extract=(apk,path)=>require('node:child_process').execFileSync('unzip',['-p',apk,'assets/'+path],{maxBuffer:8000000})
 let browser
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  async function signup(name){
   const p=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true})
   p.setDefaultTimeout(50000)
   if(process.env.LIVE_ANDROID)await p.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' VynkLive/1'})
    const orig=window.prompt
    window.prompt=(name,value)=>{
     if(name!=='ConnectChat.live')return orig(name,value)
     if(value==='ready')return window.allowNotice?'ok':'permission'
     if(value==='status')return window.nativeShare?String(window.nativeShare.mid):''
     if(value==='stop'){window.nativeShare=null;return 'ok'}
     window.nativeShare=JSON.parse(value);return 'ok'
    }
   })
   p.on('pageerror',e=>console.error(e.message))
   await p.addInitScript(()=>{
    window.mockPoint={latitude:20.2961,longitude:85.8245,accuracy:12}
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,error){if(!window.mockPoint)return error({code:1});ok({coords:window.mockPoint})}}})
   })
   const session=await p.context().newCDPSession(p)
   await session.send('Fetch.enable',{patterns:[{urlPattern:'*'}]})
   session.on('Fetch.requestPaused',async({requestId,request})=>{
    try{
     const url=new URL(request.url)
     if(url.hostname==='www.openstreetmap.org')return await session.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html'}],body:Buffer.from('Map fixture').toString('base64')})
     if(![old,alias].includes(url.host))return await session.send('Fetch.failRequest',{requestId,errorReason:'Aborted'})
     if(installed&&name==='bob_74'&&url.host===old&&request.method==='GET'&&(url.pathname==='/'||/^\/[a-zA-Z0-9_.-]+\.(?:js|css|png|svg|html|json|mp3)$/.test(url.pathname))){
      const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
      const mime={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',png:'image/png',svg:'image/svg+xml',json:'application/json',mp3:'audio/mpeg'}
      const data=extract(installed,file)
      loaded.add(installed+':'+file)
      return await session.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'content-type',value:mime[file.split('.').pop()]},{name:'cache-control',value:'no-store'}],body:data.toString('base64')})
     }
     const headers=new Headers(request.headers)
     const cookies=await p.context().cookies(request.url)
     if(cookies.length)headers.set('cookie',cookies.map(c=>c.name+'='+c.value).join('; '))
     const response=await (url.host===old?app:entry).fetch(new Request(request.url,{headers,method:request.method,body:request.postData}),env)
     await session.send('Fetch.fulfillRequest',{requestId,responseCode:response.status,responseHeaders:Array.from(response.headers,([name,value])=>({name,value})),body:Buffer.from(await response.arrayBuffer()).toString('base64')})
    }catch(e){if(!p.isClosed())console.error(e.message)}
   })
   await p.goto('https://'+old+'/')
   await p.click('#signupTab');await p.fill('#authName',name);await p.fill('#authHandle',name);await p.fill('#authPassword','local-test-9000')
   await p.click('#authSubmit');await p.waitForSelector('#app:visible')
   await p.waitForFunction(()=>!!ccIdentity)
   return p
  }
  const a=await signup('alice_74'),b=await signup('bob_74')
  await a.evaluate(()=>inviteDialog())
  const link=await a.locator('#dialog input[readonly]').first().inputValue()
  assert.ok(link.startsWith('https://'+alias+'/#join='))
  await a.evaluate(()=>closeDialog())
  await b.goto(link)
  await b.getByRole('button',{name:'Start chat',exact:true}).click()
  await b.waitForSelector('#message:visible')
  await a.waitForFunction(()=>chats.length>0)
  await a.evaluate(()=>openChat(chats[0].id))
  const click=async(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
  async function select(){await b.click('#attach');await click(b,'Location')}
  await select()
  await b.screenshot({path:'/tmp/geo-select.png'})
  await click(b,'Send current location')
  await a.waitForSelector('.geo-card')
  await a.click('.geo-card')
  await a.waitForSelector('.geo-map')
  assert.match(await a.locator('.geo-map').getAttribute('src'),/20.2961%2C85.8245/)
  await a.evaluate(()=>closeDialog())
  console.log('PASS encrypted fixed pin and map marker')
  await select();await click(b,'15 min')
  await b.waitForSelector('.geo-active:visible')
  await a.getByText('View live map',{exact:true}).click()
  await a.waitForSelector('.geo-map:visible')
  await a.screenshot({path:'/tmp/geo-map.png'})
  const record=await env.DB.prepare('SELECT * FROM live_locations').bind().first()
  assert.ok(record.point.startsWith('CC2:')&&!record.point.includes('20.2961'))
  await b.evaluate(()=>window.mockPoint.latitude=20.305)
  await a.waitForFunction(()=>document.querySelector('.geo-coordinates')?.innerText.includes('20.305'),null,{timeout:44000})
  console.log('PASS encrypted moving location received')
  await click(b,'Stop sharing')
  await a.getByText(/Live location ended/).waitFor()
  assert.equal(await a.locator('.geo-map').count(),0)
  console.log('PASS stop removed point and map')
  await select();await b.evaluate(()=>window.mockPoint=null);await click(b,'1 hour')
  await b.getByText(/permission denied/).waitFor()
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM live_locations').bind().first()).n,0)
  console.log('PASS permission denial')
  await b.evaluate(()=>window.mockPoint={latitude:42,longitude:1,accuracy:60})
  await click(b,'8 hours');await b.waitForSelector('.geo-active:visible')
  await b.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  await b.waitForTimeout(800)
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM live_locations').bind().first()).n,0)
  console.log('PASS page exit')
  if(process.env.LIVE_ANDROID){
   await select()
   const box=b.locator('.geo-background input')
   assert.equal(await box.isChecked(),false)
   await box.check();await click(b,'1 hour')
   await b.getByText(/Allow Vynk notifications/).waitFor()
   assert.equal(await b.evaluate(()=>!!window.nativeShare),false)
   await b.evaluate(()=>window.allowNotice=true)
   await click(b,'1 hour')
   await b.waitForSelector('.geo-active:visible')
   await b.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
   const s=await b.evaluate(()=>window.nativeShare)
   assert.ok(s.mid&&s.remaining<=3600000)
   const {execFileSync:run}=require('node:child_process')
   const dir=require('node:fs').mkdtempSync('/tmp/vynk-java-')
   run('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',dir,'android/src/in/connectchat/stable/LiveCipher.java','android/tests/LiveCipherTest.java'])
   const [n,c,...updates]=run('java',['-cp',dir,'in.connectchat.stable.LiveCipherTest'],{input:[s.key,s.cid,''].join(String.fromCharCode(10))}).toString().trim().split(/\s+/)
   const point='CC2:'+JSON.stringify({...JSON.parse(s.envelope.slice(4)),n,c})
   await b.evaluate(({mid,point})=>rawAPI('live-location',{action:'update',mid,point}),{mid:s.mid,point})
   await a.evaluate(()=>closeDialog())
   await a.getByText('📍 Live location · 1 hour',{exact:true}).last().click()
   await a.waitForFunction(()=>document.querySelector('.geo-coordinates')?.innerText.includes('20.308'))
   if(process.env.LIVE_LONG){
    const cookies=await b.context().cookies('https://'+old)
    const cookie=cookies.map(x=>x.name+'='+x.value).join('; ')
    const send=async data=>{
     const r=await app.fetch(new Request('https://'+old+'/api/live-location',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({mid:s.mid,...data})}),env)
     assert.equal(r.status,200)
    }
    await b.close()
    await click(a,'Check updates for 2 minutes')
    await a.locator('.geo-report').filter({hasText:/left/}).waitFor()
    console.log('START receiver check with sender page closed')
    for(let i=0;i<11;i++){
     await a.waitForTimeout(12000)
     const point='CC2:'+JSON.stringify({...JSON.parse(s.envelope.slice(4)),n:updates[2*i],c:updates[2*i+1]})
     await send({action:'update',point})
    }
    const report=await a.locator('.geo-report').innerText()
    console.log(report)
    assert.match(report,/Steady updates/)
    await send({action:'stop'})
   }else{
    await click(b,'Stop sharing')
    assert.equal(await b.evaluate(()=>window.nativeShare),null)
   }
   await a.getByText(/Live location ended/).waitFor()
   console.log('PASS simulated native handoff, notification permission, page exit, JVM encrypted update, browser decryption and manual stop')
  }
 }finally{await browser?.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

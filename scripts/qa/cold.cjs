const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const host='http://127.0.0.1:'+(Number(process.env.PORT)||3286)
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:[...(process.env.Y4M?['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+process.env.Y4M]:[]),'--disable-renderer-backgrounding','--disable-background-timer-throttling','--allow-loopback-in-peer-connection','--autoplay-policy=no-user-gesture-required']})
 let stalled=0
 async function open(side,mode){
  const p=await browser.newPage({serviceWorkers:'block'})
  if(process.env.Y4M)await p.addInitScript(()=>{window.useFixture=true;window.quick=true})
  if(process.env.HTTPS_ONLY==='1'){
   await p.addInitScript(()=>{
    window.verifyHTTPS=true
    window.externalIce=0
    window.RTCPeerConnection=class extends window.RTCPeerConnection{
     constructor(config){super(config);window.externalIce+=config.iceServers.length}
    }
   })
   await p.route('**/api/ice',r=>{throw Error('Unexpected ICE request')})
   await p.route('**/api/media',async r=>{await new Promise(done=>setTimeout(done,process.env.SLOW_LINK==='1'?720:210));await r.continue().catch(()=>{})})
  }
  if(process.env.EXTERNAL_AUTO==='1')await p.addInitScript(()=>{
   // Exclude direct localhost candidates to test the actual external TURN or HTTPS path.
   const Peer=window.RTCPeerConnection
   window.RTCPeerConnection=class extends Peer{
    constructor(config){super({...config,iceTransportPolicy:'relay'})}
   }
  })
  if(process.env.FAIL_ONE_RELAY==='1'){
   // Local fault injection. Never make a request to a real provider.
   await p.route('**/api/ice',async r=>{
    const response=await r.fetch()
    const data=await response.json()
    data.servers.unshift({urls:'turn:fixture.expressturn.com:3478?transport=udp',username:'local',credential:'test'})
    await r.fulfill({response,json:data})
   })
   await p.addInitScript(()=>{
    const Peer=window.RTCPeerConnection
    window.RTCPeerConnection=class extends Peer{
     constructor(config){
      const bad=config.iceServers.some(s=>String(s.urls).includes('fixture.expressturn.com'))
      const iceServers=config.iceServers.filter(s=>!String(s.urls).includes('fixture.expressturn.com'))
      super({...config,iceServers})
      if(bad)queueMicrotask(()=>this.dispatchEvent(Object.assign(new Event('icecandidateerror'),{errorCode:701,url:'turn:fixture.expressturn.com:3478'})))
     }
    }
   })
  }
  if(process.env.ICE_DIAGNOSTICS==='1'){
   await p.addInitScript(()=>{
    const Peer=window.RTCPeerConnection
    window.RTCPeerConnection=class extends Peer{
     constructor(config){
      super(config)
      window.iceIssues=window.iceIssues||new Set()
      this.addEventListener('icecandidateerror',e=>{
       const transport=e.url?.startsWith('turns:')?'TLS':e.url?.includes('tcp')?'TCP':'UDP'
       const reason=/lookup|resolve/i.test(e.errorText)?'lookup':/timed out|timeout/i.test(e.errorText)?'timeout':/unreachable/i.test(e.errorText)?'unreachable':'other'
       window.iceIssues.add([transport,e.errorCode,reason].join(' '))
      })
     }
    }
   })
  }
  const fromAPK=new Set()
  if(process.env.TEST_APK){
   if(!process.env.OLDER_APK)await p.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' ConnectChatHandoff/1'})
    window.handoff=[]
    window.prompt=(message,id)=>{
     if(message!=='ConnectChat.callReady')return null
     window.handoff.push({ring:id,visible:!document.getElementById('callOverlay').hidden})
     return 'ok'
    }
   })
   const apk=side==='b'&&process.env.OLDER_APK||process.env.TEST_APK
   const asset=name=>require('node:child_process').execFileSync('unzip',['-p',apk,'assets/'+name])
   await p.route(host+'/qa/'+side,r=>r.fulfill({contentType:'text/html',body:asset('index.html').toString().replace('</head>','<script src="/qa/client.js"></script></head>')}))
   await p.route(/\/[a-z0-9.-]+\.(js|css)$/,r=>{
    const name=new URL(r.request().url()).pathname.slice(1)
    if(name.includes('/'))return r.continue()
    fromAPK.add(name)
    return r.fulfill({contentType:name.endsWith('.js')?'application/javascript':'text/css',body:asset(name)})
   })
  }
  if(process.env.DROP_STOP){
   let dropped=false
   await p.route('**/api/signal',r=>{
    const {type}=r.request().postDataJSON().payload
    if(dropped||!['hangup','decline'].includes(type))return r.continue()
    dropped=true
    console.log('Dropping first '+type+' from '+side)
    return r.abort('connectionreset')
   })
  }
  if(process.env.LOSE_ACK==='1'){
   const lost=new Set()
   await p.route('**/api/signal',async r=>{
    const {type}=r.request().postDataJSON().payload
    if(!['offer','answer'].includes(type)||lost.has(type))return r.continue()
    const response=await r.fetch()
    assert.equal(response.status(),200)
    lost.add(type)
    console.log('Simulated lost '+type+' acknowledgement after server acceptance')
    return r.abort('connectionreset')
   })
  }
  if(process.env.STALL_HINT==='1')await p.route('**/api/signal',async r=>{
   if(r.request().postDataJSON()?.payload?.type!=='fallback')return r.continue()
   stalled++
   // Keep the optional signal unanswered until the page closes.
  })
  if(process.env.DROP_HINT==="1")await p.route("**/api/signal",r=>r.request().postDataJSON()?.payload?.type==="fallback"?r.abort():r.continue())
  if(process.env.BLOCK_RTC==='1')await p.addInitScript(()=>{
   // Simulate an unreachable ICE path. Never modify the production caller.
   const Peer=window.RTCPeerConnection
   window.RTCPeerConnection=class extends Peer{
    constructor(config){
     super({...config,iceServers:[],iceTransportPolicy:'relay'})
     this.addEventListener('icegatheringstatechange',()=>{
      if(this.iceGatheringState==='complete')this.dispatchEvent(Object.assign(new Event('icecandidateerror'),{errorCode:701,url:'turn:test.invalid:80'}))
     })
    }
   }
  })
  await p.route('**/api/state*',r=>r.continue({headers:{...r.request().headers(),'x-qa':side}}))
  await p.goto(host+'/qa/'+side)
  if(process.env.TEST_APK)for(const name of ['calls.js','app.js','advanced-client.js'])assert(fromAPK.has(name),name+' not loaded from APK')
  await p.waitForFunction(()=>window.qaReady&&user&&chat()?.other)
  await p.evaluate(mode=>window.prepare(mode),mode)
  return p
 }
 try{
 const blocked=process.env.BLOCK_RTC==='1',external=process.env.EXTERNAL_AUTO==='1'
 let failedProbe=false
 if(process.env.PROBE==='1'){
  const a=await open('a','auto')
  await a.evaluate(()=>mediaSettings())
  await a.getByText('Check TURN on this network').click()
  await a.waitForFunction(()=>!document.querySelector('#dialog .primary').disabled)
  const report=await a.locator('#dialog [role=status]').innerText()
  console.log(report)
  if(process.env.ICE_DIAGNOSTICS==='1')console.log(await a.evaluate(()=>Array.from(window.iceIssues||[])))
  if(process.env.FAIL_ONE_RELAY==='1')assert.match(report,/ExpressTURN · TURN 701/)
  failedProbe=!report.includes('TURN passed')
  if(failedProbe&&external){
   assert.match(report,/Automatic will prefer encrypted HTTPS/)
   assert.equal(await a.evaluate(()=>recentlyUnreachable()),true)
  }else{
   assert.match(report,/TURN passed · [1-9][0-9]* ms/)
   assert.equal(await a.evaluate(()=>recentlyUnreachable()),false)
  }
  assert.equal((await (await fetch(host+'/api/ringing',{headers:{'X-QA':'b'}})).json()).call,null)
  await a.close()
  if(process.env.PROBE_ONLY==='1')return
 }
 for(const route of process.env.STALL_HINT||process.env.LOSE_ACK||process.env.DROP_STOP?['compat']:process.env.DIRECT_HD?['direct']:process.env.HTTPS_ONLY==='1'?['compat']:blocked||external?['auto']:process.env.RELAY_ONLY==='1'?['relay']:['relay','compat','direct'])for(const kind of process.env.VIDEO_ONLY?['video']:['voice','video']){
  const a=await open('a',route)
  if(failedProbe&&external)await a.evaluate(()=>pauseRelayRetry())
  await a.evaluate(kind=>window.dial(kind),kind)
  if(failedProbe&&external)assert.equal(await a.evaluate(()=>call?.fastFallback),true)
  await new Promise(r=>setTimeout(r,3000))
  const ringing=await (await fetch(host+'/api/ringing',{headers:{'X-QA':'b'}})).json()
  assert.equal(ringing.call?.kind,kind)
  if(process.env.DROP_STOP){
   const decline=process.env.DROP_STOP==='decline'
   const receiver=decline?await open('b',route):null
   if(receiver)await receiver.waitForFunction(()=>window.canAnswer())
   await (receiver||a).evaluate(()=>document.getElementById('endCall').click())
   await (receiver||a).waitForFunction(()=>!call)
   const deadline=Date.now()+5500
   let active
   do{
    await new Promise(r=>setTimeout(r,200))
    active=(await (await fetch(host+'/api/ringing',{headers:{'X-QA':'b'}})).json()).call
   }while(active&&Date.now()<deadline)
   assert.equal(active,null,'Still ringing after cancellation')
   if(receiver){await a.waitForFunction(()=>!call,null,{timeout:6000});await receiver.close()}
   await a.close()
   console.log('PASS',kind,decline?'decline':'cancel before receiver opens')
   continue
  }
  const b=await open('b',route)
  await b.waitForFunction(()=>window.canAnswer())
  if(process.env.TEST_APK&&!process.env.OLDER_APK){
   await b.waitForFunction(()=>window.handoff.length>0)
   assert.deepEqual(await b.evaluate(()=>window.handoff[0]),{ring:ringing.call.id,visible:true})
  }
  if(process.env.STALL_HINT){
   const before=stalled
   await b.evaluate(()=>{window.answerTest()})
   await b.waitForFunction(()=>call?.relay,{},{timeout:7000})
   await b.waitForFunction(()=>!!call?.exchange,{},{timeout:3000})
   assert(stalled>before)
   console.log('PASS media exchange started with the fallback signal stalled')
  }else await b.evaluate(()=>window.answerTest())
  const deadline=Date.now()+30000
  let reports
  do{
   await new Promise(r=>setTimeout(r,500))
   reports=await Promise.all([a,b].map(p=>p.evaluate(async()=>{
    const report=await window.measure()
    if(call?.pc&&!call.relay){
     const stats=await call.pc.getStats()
     for(const t of stats.values())if(t.type==='transport'&&t.selectedCandidatePairId){
      const pair=stats.get(t.selectedCandidatePairId)
      report.local=stats.get(pair.localCandidateId)?.candidateType
      report.remote=stats.get(pair.remoteCandidateId)?.candidateType
      if(report.local==="relay"||report.remote==="relay")report.path="relay"
     }
    }
    return report
   })))
   if(reports.every(r=>r.audio>0&&(kind==='voice'||r.video>1)&&(route==='relay'?r.local==='relay'&&r.remote==='relay':route==='direct'?['direct','relay'].includes(r.path):external?['compat','relay'].includes(r.path):r.path===(blocked?'compat':route))))break
  }while(Date.now()<deadline)
  console.log(kind,route,JSON.stringify(reports))
  assert.ok(reports.every(r=>r.audio>0&&(kind==='voice'||r.video>1)&&(route==='relay'?r.local==='relay'&&r.remote==='relay':route==='direct'?['direct','relay'].includes(r.path):external?['compat','relay'].includes(r.path):r.path===(blocked?'compat':route))))
  if(process.env.HTTPS_ONLY==='1')for(const p of [a,b])assert.equal(await p.evaluate(()=>window.externalIce),0)
  if(process.env.DIRECT_HD&&kind==='video'){
   const sample=()=>Promise.all([a,b].map(page=>page.evaluate(async()=>{
    const report=[...(await call.pc.getStats()).values()].find(x=>x.type==='inbound-rtp'&&x.kind==='video')
    return [report.frameWidth,report.frameHeight,report.framesDecoded,report.timestamp,qualityLine.textContent,report.framesRendered,report.framesDropped,report.freezeCount,report.qualityLimitationReason]
   })))
   await new Promise(r=>setTimeout(r,10000))
   let start=await sample()
   for(let j=0;j<Number(process.env.WINDOWS||1);j++){
    await new Promise(r=>setTimeout(r,8000))
    const end=await sample()
    for(const [i,r] of end.entries()){
     const fps=1000*(r[2]-start[i][2])/(r[3]-start[i][3])
     console.log('Direct video',JSON.stringify({side:i,interval:j,width:r[0],height:r[1],fps:+fps.toFixed(2),meter:r[4],drops:r[6]-start[i][6],freezes:r[7]-start[i][7]}))
    }
    start=end
   }
  }
  if(process.env.HTTPS_ONLY==='1'&&kind==='video'){
   await new Promise(r=>setTimeout(r,8000))
   for(const page of [a,b]){
    const metrics=await page.evaluate(()=>{
     const width=Math.max(...pictures.slice(-8).map(x=>x[1]))
     const fps=(pictures.length-1)*1000/(pictures.at(-1)[0]-pictures[0][0])
     const gaps=pictures.slice(1).map((v,i)=>v[0]-pictures[i][0]).sort((a,b)=>a-b)
     const distinct=pictures.filter((x,i)=>x[3]!==undefined&&x[3]!==pictures[i-1]?.[3])
     const uniqueFPS=distinct.length<2?0:(distinct.length-1)*1000/(distinct.at(-1)[0]-distinct[0][0])
     const hd=pictures.filter(x=>x[1]===1280&&x[2]===720).length
     const meter=typeof qualityLine==='undefined'?'':qualityLine.textContent
     return {encodeStats,batches:batches.join(","),hd,meter,width,height:pictures.at(-1)[2],uniqueFPS:+uniqueFPS.toFixed(2),fps:+fps.toFixed(2),frames:pictures.length,p95:Math.round(gaps[Math.floor(gaps.length*.95)])}
    })
    console.log("Decoded images",JSON.stringify(metrics))
    if(process.env.DIAGNOSTIC){console.log('Measurement only. HD target met:',metrics.hd===metrics.frames&&metrics.uniqueFPS>=29.5);continue}
    if(process.env.SLOW_LINK==='1')assert.ok(metrics.width===320&&metrics.fps>1)
    else if(process.env.BASELINE==='1'||process.env.OLDER_APK)assert.ok(metrics.width===640&&metrics.fps>4)
    else assert.ok(metrics.width===1280&&metrics.height===720&&metrics.hd===metrics.frames&&metrics.uniqueFPS>=29.5&&metrics.meter.includes("1280 × 720"))
   }
  }
  console.log('PASS with receiver opened after ringing')
  assert.equal((await (await fetch(host+'/api/ringing',{headers:{'X-QA':'b'}})).json()).call,null)
  await a.evaluate(()=>finish())
  await b.waitForFunction(()=>!call,{},{timeout:9000})
  await b.close();await a.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

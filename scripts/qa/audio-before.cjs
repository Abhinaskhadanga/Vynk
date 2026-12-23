const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--use-fake-device-for-media-stream','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--autoplay-policy=no-user-gesture-required']})
 try{
 const errors=[]
 async function media(video=false,path='direct'){
  for(let i=0;i<60;i++){
   const reports=await Promise.all([a,b].map(p=>p.evaluate(async()=>({...await measure(),local:call?.hasCandidate,gathering:call?.pc.iceGatheringState}))))
   if(i%15===0)console.log(JSON.stringify(reports))
   if(reports.every(r=>r.path===path&&r.audio>0&&(!video||r.video>1))){console.log('PASS media',JSON.stringify(reports));return}
   await new Promise(resolve=>setTimeout(resolve,250))
  }
  throw Error('No bilateral '+path+' media')
 }
 const [a,b]=await Promise.all(['a','b'].map(async side=>{
  const p=await browser.newPage({permissions:['microphone','camera'],serviceWorkers:'block',viewport:{width:375,height:740}})
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)})
  await p.route("**/api/**",r=>r.continue({headers:{...r.request().headers(),"x-qa":side}}))
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3286)+'/qa/'+side)
  await p.waitForFunction(()=>window.qaReady&&user&&chat()?.other,null,{timeout:9000})
  return p
 }))
 for(const p of [a,b])await p.evaluate(()=>prepare('direct'))
 await b.evaluate(()=>{const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){
 if(this.id==='remoteVideo'||this.id==='callAudio'){
 if(!window.retry)return Promise.reject(new DOMException('gesture required','NotAllowedError'))
 }return play.call(this)}})
 await a.evaluate(()=>dial('voice'))
 await b.waitForFunction(()=>canAnswer(),null,{timeout:7500})
 await b.evaluate(async()=>{await receiveSignal({sender:call.other,payload:{callId:call.id,type:'ice',candidate:{candidate:'candidate:101 1 udp 1 127.0.0.1 49234 typ host',sdpMid:'0'}}})});assert(await b.evaluate(()=>call.inIce.length>0))
 await b.evaluate(()=>answerTest())
 assert.equal(await b.evaluate(()=>call.inIce.length),0)
 console.log('PASS pre-SDP ICE queued then drained')

 for(let step of ['original','audio-only']){
  if(step==='audio-only')for(const p of [a,b])await p.evaluate(async()=>{
    const sink=new Audio();window.testSink=sink
    sink.srcObject=new MediaStream(call.remoteStream.getAudioTracks())
    await sink.play()
  })
  await new Promise(r=>setTimeout(r,3700))
  for(const p of [a,b])console.log(step,await p.evaluate(async()=>{
   const records=[...await call.pc.getStats()].map(row=>row[1])
   const audio=records.find(r=>r.kind==='audio'&&r.type==='inbound-rtp')
   return [call.pc.connectionState,remoteVideo.paused,call.remoteStream.getTracks().map(t=>[t.kind,t.muted]),audio?.packetsReceived,audio?.totalAudioEnergy]
  }))
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

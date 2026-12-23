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
 await b.evaluate(()=>{callSound.autoplay=false;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){
 if(this.id==='remoteVideo'||this.id==='callAudio'){
 if(!window.retry)return Promise.reject(new DOMException('gesture required','NotAllowedError'))
 }return play.call(this)}})
 await a.evaluate(()=>dial('voice'))
 await b.waitForFunction(()=>canAnswer(),null,{timeout:7500})
 await b.evaluate(async()=>{await receiveSignal({sender:call.other,payload:{callId:call.id,type:'ice',candidate:{candidate:'candidate:101 1 udp 1 127.0.0.1 49234 typ host',sdpMid:'0'}}})});assert(await b.evaluate(()=>call.inIce.length>0))
 await b.evaluate(()=>answerTest())
 assert.equal(await b.evaluate(()=>call.inIce.length),0)
 console.log('PASS pre-SDP ICE queued then drained')
 console.log('before retry',await b.evaluate(()=>({hidden:remoteVideo.hidden,button:!unmute.hidden,audio:!!document.querySelector('#callAudio')})))
 await b.evaluate(()=>{unmute.addEventListener('click',()=>{window.retry=true},{capture:true,once:true}); window.savedCall=call;window.savedTrack=call.stream.getAudioTracks()[0]})
 await b.getByText('Play audio',{exact:true}).click({timeout:4000})
 await b.waitForFunction(()=>window.retry&&!callSound.paused);await b.evaluate(()=>{callSound.autoplay=true})
 await media()
 console.log('PASS bilateral inbound audio energy after explicit playback retry')
 console.log('playback',await b.evaluate(()=>({paused:($('callAudio')||remoteVideo).paused,muted:($('callAudio')||remoteVideo).muted})))
 const playback=await b.evaluate(async()=>{
  const output=$('callAudio')||$('remoteVideo')
  output.pause()
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise(r=>setTimeout(r,400))
  return {paused:output.paused,retryVisible:!unmute.hidden}
 })
 console.log('interruption',playback)
 assert(!playback.paused||playback.retryVisible)
 assert.equal(await b.evaluate(()=>callSound.srcObject.getAudioTracks().length===1&&!callSound.paused&&!callSound.muted&&remoteVideo.muted),true)
 await b.evaluate(()=>{call.pc.ontrack({track:call.remoteStream.getAudioTracks()[0],receiver:{}});call.pc.onconnectionstatechange()})
 await b.waitForFunction(()=>call?.started,null,{timeout:12000});await b.locator('#toggleMic').click()
 assert.equal(await b.evaluate(()=>savedTrack.enabled),false)
 await b.locator('.hold-call').click()
 assert.equal(await b.evaluate(()=>call.held&&callSound.muted&&!savedTrack.enabled),true)
 await b.locator('.hold-call').click()
 assert.equal(await b.evaluate(()=>!call.held&&!callSound.muted&&!savedTrack.enabled),true)
 await b.locator('#toggleMic').click()
 assert.equal(await b.evaluate(()=>savedTrack.enabled),true)
 console.log('PASS mute survives hold and resume, unmute restores track')
 await b.locator('#endCall').click()
 await a.waitForFunction(()=>!call,null,{timeout:9000})
 console.log('cleanup',await b.evaluate(()=>({track:savedTrack.readyState,pc:savedCall.pc.connectionState,retainedHandler:!!savedCall.pc.ontrack})))
 assert.equal(await b.evaluate(()=>!savedCall.pc.ontrack&&!callSound.srcObject&&savedTrack.readyState==='ended'&&savedCall.pc.connectionState==='closed'),true)
 await a.evaluate(async()=>{
  const gum=navigator.mediaDevices.getUserMedia
  navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('blocked','NotAllowedError')}
  let denied=false
  try{await dial('voice')}catch(e){denied=e.message.includes('Allow microphone')}
  finally{navigator.mediaDevices.getUserMedia=gum}
  if(!denied||call)throw Error('permission denial left an active call')
  let first=true
  navigator.mediaDevices.getUserMedia=async o=>{
   if(first){first=false;throw new DOMException('constraints','OverconstrainedError')}
   return gum(o)
  }
 })
 await a.evaluate(()=>dial('video'))
 await b.waitForFunction(()=>canAnswer(),null,{timeout:9000})
 await b.evaluate(()=>answerTest())
 await media(true);await a.waitForFunction(()=>call.displayChannel?.readyState==='open')
 console.log('PASS permission denial, constraint retry, second call and bilateral video decoding')
 const oldIce=await a.evaluate(()=>call.pc.localDescription.sdp.match(/a=ice-ufrag:([^\r\n]+)/)[1])
 await b.evaluate(async()=>{
  if(!call.restartCapable)throw Error('no restart negotiation')
  const pc=call.pc
  Object.defineProperty(pc,'connectionState',{value:'disconnected',configurable:true})
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true})
  pc.onconnectionstatechange();checkConnection(call)
  if(call.recovering||!call.offlineSince)throw Error('Negotiation while offline')
  delete navigator.onLine;window.dispatchEvent(new Event('online'))
  delete pc.connectionState
  if(!call.recovering)throw Error('No restart after network return')
 })
 await a.waitForFunction(old=>call?.round&&!call.waitingForRestart&&call.pc.signalingState==='stable'&&!call.pc.localDescription.sdp.includes('a=ice-ufrag:'+old),oldIce,{timeout:15000})
 await b.waitForFunction(()=>call?.round&&call.pc.signalingState==='stable'&&!call.relay)
 assert.equal(await b.evaluate(()=>call.round),await a.evaluate(()=>call.round))
 await a.evaluate(async()=>{
  const before=call.pc.remoteDescription.sdp
  await receiveSignal({sender:call.other,payload:{callId:call.id,type:'restart-answer',round:call.round,sdp:{type:'answer',sdp:'invalid'}}})
  if(call.pc.remoteDescription.sdp!==before)throw Error('duplicate applied')
  const sender=call.screenSender
  if(!sender.getParameters().encodings[0].maxFramerate)throw Error('Missing frame rate cap')
 })
 const beforePackets=await Promise.all([a,b].map(p=>p.evaluate(()=>measure())))
 await Promise.all([a,b].map((p,i)=>p.waitForFunction(async old=>{
  const now=await measure()
  return now.path==='direct'&&now.video>old.video&&now.audio>old.audio
 },beforePackets[i],{timeout:10000})))
 await media(true)
 console.log('PASS ICE restart and fresh credentials, duplicate reply ignored, capped video with audio')

 await a.evaluate(async()=>{
  const sender=call.screenSender,old=sender.track
  navigator.mediaDevices.getDisplayMedia=async()=>document.createElement('canvas').captureStream(10)
  await toggleDisplay()
  if(sender.track===old)throw Error('share not sent')
 })
 await b.waitForFunction(()=>call?.remoteScreen,null,{timeout:5000})
 assert.equal(await b.evaluate(()=>getComputedStyle(remoteVideo).objectFit),'contain')
 await a.evaluate(()=>call.display.track.dispatchEvent(new Event('ended')))
 await a.waitForFunction(()=>!call.display&&call.screenSender.track===call.stream.getVideoTracks()[0])
 await b.waitForFunction(()=>!call.remoteScreen)
 await a.locator('#toggleCam').click()
 await a.locator('.flip-camera').click()
 await a.waitForFunction(()=>!call.switching&&call.facing==='environment',null,{timeout:4000})
 assert.equal(await a.evaluate(()=>!call.screenSender.track.enabled),true)
 console.log('PASS share/stop, camera restoration and disabled-state preservation on flip')
 await a.evaluate(()=>finish())
 await b.waitForFunction(()=>!call,null,{timeout:9000})
 await b.evaluate(()=>finish())
 for(const p of [a,b])await p.evaluate(()=>prepare('auto'))
 await a.evaluate(()=>dial('voice'))
 await b.waitForFunction(()=>canAnswer())
 await b.evaluate(()=>answerTest())
 await a.waitForFunction(()=>call?.started&&call.mediaKey)
 await a.evaluate(()=>{
  call.restartCapable=false // Simulate a 5.20.4 peer without restart support.
  Object.defineProperty(call.pc,'connectionState',{value:'failed',configurable:true})
  call.pc.onconnectionstatechange()
 })
 await media(false,'compat')
 console.log('PASS simulated ICE failure to encrypted HTTPS, bilateral PCM')
 await b.evaluate(()=>finish())
 await a.waitForFunction(()=>!call,null,{timeout:9000})
 await a.evaluate(()=>finish())
 await a.context().setOffline(true)
 await a.locator('#message').fill('test queue')
 await a.evaluate(()=>$('compose').requestSubmit())
 assert.equal(await a.evaluate(()=>offlineText.size),1)
 await a.locator('#message').fill('test queue edited')
 assert.equal(await a.evaluate(()=>offlineText.size),0)
 await a.evaluate(()=>$('compose').requestSubmit())
 await a.context().setOffline(false)
 await b.waitForFunction(()=>msgs.filter(m=>m.body==='test queue edited').length===1,null,{timeout:12000})
 console.log('PASS offline draft cancellation and single encrypted delivery on reconnect')
 await a.locator('#message').fill('typing test')
 await b.waitForFunction(()=>typing.length>0,null,{timeout:8500})
 await a.locator('#message').fill('')
 console.log('PASS typing indicator')
 for(const p of [a,b])await p.evaluate(()=>prepare('direct'))
 await a.evaluate(()=>dial('voice'))
 await b.waitForFunction(()=>canAnswer(),null,{timeout:9000})
 await b.evaluate(()=>{window.ringing=call})
 await b.locator('#endCall').click()
 await a.waitForFunction(()=>!call,null,{timeout:9000})
 assert(await b.evaluate(()=>!call&&!ringing.tones.size))
 console.log('PASS reject and ringing cleanup')
 await a.evaluate(async()=>{
  const old=api
  let done
  const pending=new Promise(r=>done=r)
  const track={stopped:false,stop(){this.stopped=true}}
  const pc={closed:false,close(){this.closed=true}}
  room={id:'test',peers:new Map([['other',{pc}]]),stream:{getTracks:()=>[track]}}
  api=()=>pending
  const leaving=leaveRoom()
  if(room||!pc.closed||!track.stopped)throw Error('Room teardown waited for network')
  done();await leaving;api=old
 })
 console.log('PASS room cleanup before stalled signaling completes')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

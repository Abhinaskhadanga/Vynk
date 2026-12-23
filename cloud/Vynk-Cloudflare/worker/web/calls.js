'use strict'
const callWorker='serviceWorker' in navigator?Promise.race([
 navigator.serviceWorker.register('/sw.js',{scope:'/'}).then(()=>navigator.serviceWorker.ready).catch(()=>null),
 new Promise(resolve=>setTimeout(()=>resolve(null),12000))
]):Promise.resolve(null)
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='check-calls'&&user){setTab('calls');sync()}})
let lastHandoff=-Infinity
function resumeCalls(){
 lastHandoff=-Infinity
 sync()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)resumeCalls()})
// Leave Android in charge during cold starts, lock screens and failed refreshes.
function confirmCallScreen(snapshot){
 if(!navigator.userAgent.includes('ConnectChatHandoff/1')||document.hidden||AppLock.locked())return
 const incoming=snapshot.calls.find(c=>c.callee===snapshot.user.id&&c.state==='ringing'&&snapshot.serverTime-c.created<55000)
 if(incoming&&(call?.id!==incoming.id||$('callOverlay').hidden))return
 if(performance.now()-lastHandoff<4000)return
 requestAnimationFrame(()=>{
  if(document.hidden||AppLock.locked()||user?.id!==snapshot.user.id||calls!==snapshot.calls)return
  if(incoming&&(call?.id!==incoming.id||$('callOverlay').hidden))return
  if(prompt('ConnectChat.callReady',incoming?.id||'')==='ok')lastHandoff=performance.now()
 })
}
function clearAlert(){callWorker.then(async r=>{if(r)for(const n of await r.getNotifications({tag:'cc-call'}))n.close()}).catch(()=>{})}
async function alertSettings(){
 const d=openDialog('Call alerts'),section=el('div','alert-info')
 d.append(section)
 section.append(el('p','','Allow notifications to get an incoming call alert when the chat tab is closed. Tap the alert to open the app and accept. Stay signed in on this device.'))
 if(navigator.userAgent.includes('ConnectChatAndroid/')){
  const listener=navigator.userAgent.includes('ConnectChatAlerts/1')?prompt('ConnectChat.callStatus','status'):null
  section.replaceChildren(el('strong','',listener||'Background call checklist'),
   el('p','','1. Turn on Alerts at the top of Vynk. Allow notifications and keep the listener notification active.'),
   el('p','','2. From the Android toolbar menu, choose Test ringtone. If silent, check Incoming call sound and alerts, volume and Do Not Disturb.'),
   el('p','','3. Lock this phone. Call it from another account on a different network. Tap Open call, unlock and accept. Check sound both ways and movement on both video screens.'),
   el('p','','Android may delay alerts during deep sleep. After a restart or force-stop, reopen Vynk and check the switch.'),
   btn('Call connection',mediaSettings))
  return
 }
 if(!('Notification'in window&&'PushManager'in window&&'serviceWorker'in navigator)){
  section.append(el('p','','This browser does not offer Web Push here. On iPhone or iPad, add Vynk to your Home Screen and open it there.'));return
 }
 const [reg,settings]=await Promise.all([callWorker,api('call-settings')])
 if(!reg||!settings.key){section.append(el('p','','Alerts are unavailable. Open the site in a regular browser window and try again.'));return}
 const sub=await reg.pushManager.getSubscription()
 const on=settings.enabled&&sub&&Notification.permission==='granted'
 section.append(el('strong','',on?'Alerts enabled on this device':'Alerts off on this device'))
 if(Notification.permission==='denied')section.append(el('p','','Allow notifications in your browser’s site settings and reopen this panel.'))
 if(on){
  section.append(btn('Send a test alert',async()=>{await api('call-alerts',{test:true});toast('Test sent. Check your notifications.')}))
 }
 if(!on&&Notification.permission!=='denied')section.append(btn('Enable call alerts',async()=>{
  const permission=await Notification.requestPermission()
  if(permission!=='granted')throw Error('Allow notifications in browser settings to continue.')
  const key=Uint8Array.from(atob(settings.key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  let current=await reg.pushManager.getSubscription()
  if(current&&String(new Uint8Array(current.options.applicationServerKey))!==String(key)){await current.unsubscribe();current=null}
  current=current||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
  await api('call-alerts',{endpoint:current.endpoint})
  await alertSettings()
 },'primary'))
 if(settings.enabled||sub)section.append(btn('Disable call alerts',async()=>{
  await api('call-alerts',{disable:true});await sub?.unsubscribe();clearAlert();await alertSettings()
 }))
 section.append(el('p','','Background alerts depend on your browser, network and system settings. They stop when you sign out or your session expires.'))
}
// Local peers can only exchange this nonce through relay candidates. No media or call signaling.
// Only remember a network-wide failure briefly. Never store a hostname, IP or credential.
const retryStorage='cc-retry-rtc-until'
function resetRelayRetry(){localStorage.removeItem(retryStorage)}
function pauseRelayRetry(){localStorage.setItem(retryStorage,String(Date.now()+300000))}
function recentlyUnreachable(){
 const remaining=Number(localStorage.getItem(retryStorage))-Date.now()
 return remaining>0&&remaining<=300000
}
let previousNetwork=navigator.connection?.type
navigator.connection?.addEventListener?.('change',()=>{
 const next=navigator.connection.type
 if(next!==previousNetwork){previousNetwork=next;resetRelayRetry()}
})
window.addEventListener('online',resetRelayRetry)
async function checkTurn(signal,onReport){
 const {servers,relayStatus}=await api('ice',{probe:true})
 if(relayStatus==='no-contact')throw Error('Start an available direct chat before checking TURN.')
 if(relayStatus==='provider-denied')throw Error('The relay provider rejected the server credentials. Select Automatic and contact the site owner.')
 if(relayStatus==='provider-limit')throw Error('The relay provider is limiting requests. Keep Automatic selected and try later.')
 if(relayStatus==='unavailable')throw Error('The TURN provider returned no usable credentials. Retry later or select Automatic.')
 if(signal.aborted)return
 const iceServers=servers.filter(s=>[s.urls].flat().some(x=>/^turns?:/.test(x)))
 if(!iceServers.length)throw Error('No relay credentials returned. Keep Automatic selected.')
 if(!window.RTCPeerConnection)throw Error('WebRTC is unavailable on this device.')
 const groups=new Map()
 for(const server of iceServers){
  const url=[server.urls].flat()[0]
  const label=url.includes('.expressturn.com:')?'ExpressTURN':url.includes('.metered.ca:')||url.includes('.metered.live:')?'Metered':'TURN relay'
  if(!groups.has(label))groups.set(label,[])
  groups.get(label).push(server)
 }
 const results=new Map(),passed=new Set()
 const report=()=>onReport([...groups.keys()].map(name=>name+' · '+(results.get(name)||'Checking…')).join('\n'))
 report()
 await Promise.all([...groups].map(async ([name,servers])=>{
  try{
   const ms=await testRelayGroup(servers,signal)
   passed.add(name)
   results.set(name,'TURN passed · '+ms+' ms round trip')
  }catch(e){results.set(name,e.message)}
  if(!signal.aborted)report()
 }))
 if(signal.aborted)return
 if(passed.size)resetRelayRetry()
 else{
  pauseRelayRetry()
  onReport([...results].map(([name,msg])=>name+' · '+msg).join('\n')+'\nAutomatic will prefer encrypted HTTPS for five minutes on supported devices. Run the check again to retry now.')
 }
}
function testRelayGroup(iceServers,signal){
 return new Promise((resolve,reject)=>{
  const peers=[],queues=[[],[]],nonce=crypto.randomUUID()
  let done=false,sentAt=0,allocated=false
  let unreachable=false,denied=false
  const failPath=()=>finish(allocated?'TURN allocated a relay but the test packet timed out. Try Automatic.':denied?'The TURN server denied allocation. Check the plan and credentials.':unreachable?'TURN 701 · No reachable relay on this network. Try mobile data or Wi-Fi. Keep Automatic for fallback.':'No relay allocated. Check the network and relay allowance, or use Automatic.')
  const timeout=setTimeout(failPath,18000)
  const cancel=()=>finish('Check cancelled.')
  function finish(error){
   if(done)return
   done=true
   clearTimeout(timeout)
   signal.removeEventListener('abort',cancel)
   peers.forEach(p=>p.close())
   if(error)reject(Error(error))
   else resolve(Math.max(1,Math.round(performance.now()-sentAt)))
  }
  signal.addEventListener('abort',cancel,{once:true})
  async function describe(i,description){
   await peers[i].setRemoteDescription(description)
   for(const item of queues[i])await peers[i].addIceCandidate(item)
  }
  async function start(){
   for(let i=0;i<2;i++){
    const pc=new RTCPeerConnection({iceServers,iceTransportPolicy:'relay'})
    peers.push(pc)
    // A 701 on one transport is not fatal if another transport succeeds.
    pc.onicecandidateerror=e=>{
     if(e.errorCode===701)unreachable=true
     if(e.errorCode===403)denied=true
    }
    pc.onicegatheringstatechange=()=>{
     if(!done&&!allocated&&peers.length===2&&peers.every(peer=>peer.iceGatheringState==='complete'))failPath()
    }
    pc.onicecandidate=({candidate})=>{
     if(!candidate||done||!candidate.candidate.includes(' typ relay'))return
     allocated=true;const other=1-i
     if(peers[other].remoteDescription)peers[other].addIceCandidate(candidate).catch(()=>{})
     else queues[other].push(candidate)
    }
   }
   const [a,b]=peers
   b.ondatachannel=({channel})=>{channel.onmessage=e=>{if(!done&&e.data===nonce)channel.send(nonce)}}
   const link=a.createDataChannel('relay-check')
   link.onopen=()=>{if(!done){sentAt=performance.now();link.send(nonce)}}
   link.onmessage=e=>{if(e.data===nonce)finish()}
   await a.setLocalDescription(await a.createOffer())
   await describe(1,a.localDescription)
   await b.setLocalDescription(await b.createAnswer())
   await describe(0,b.localDescription)
  }
  start().catch(()=>finish('Could not start a relay check. Check WebRTC support and your network.'))
 })
}
function mediaSettings(){
 const d=openDialog('Call connection')
 const status=el('p','','Checking TURN settings…')
 status.setAttribute('role','status')
 status.style.whiteSpace='pre-line'
 const check=btn('Check TURN on this network',async()=>{
  if(call){status.textContent='End the current call before testing.';return}
  const ctl=new AbortController(),cancel=()=>ctl.abort()
  $('dialog').addEventListener('close',cancel,{once:true})
  check.disabled=true
  status.textContent='Testing a round trip through TURN…'
  try{
   await checkTurn(ctl.signal,text=>{if(!ctl.signal.aborted)status.textContent=text})
  }catch(e){if(!ctl.signal.aborted)status.textContent=e.message}
  finally{
   $('dialog').removeEventListener('close',cancel)
   check.disabled=false
  }
 },'primary')
 check.hidden=true
 d.append(status,check,el('p','','This optional test only checks TURN. HTTPS calls do not need a passing result. One passing relay is enough. No call, camera or microphone is used.'))
 d.append(el('h3','','For your next call'))
 const choices=[['compat','Encrypted HTTPS · no TURN'],['auto','Automatic · best for HD'],['direct','WebRTC only'],['relay','Test TURN only']]
 let relayButton
 for(const [key,label] of choices){
  const button=btn((relayPreference()===key?'✓  ':'')+label,()=>{localStorage.setItem('cc-route',key);closeDialog();toast('Saved for your next call')})
  if(key==='relay'){relayButton=button;button.disabled=true}
  d.append(button)
 }
 api('call-settings').then(x=>{
  check.hidden=!x.turn
  relayButton.disabled=!x.turn
  status.textContent=x.turn?(x.relayService||'TURN')+' configured. Test each relay on this network.':'TURN is not configured. Select Automatic for HTTPS fallback.'
  if(recentlyUnreachable())status.textContent+=' Automatic temporarily prefers HTTPS. Test again to retry TURN.'
 }).catch(()=>{status.textContent='Unable to check TURN settings.'})
 const frames=el('p','frame-readout','Check how often this screen updates. The result depends on display settings and battery saver.')
 frames.setAttribute('role','status')
 const sample=btn('Check animation speed',async()=>{
  sample.disabled=true
  const stamps=[]
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const bar=el('div','frame-track'),dot=el('div','frame-dot')
  bar.append(dot);frames.after(bar)
  frames.textContent='Measuring for three seconds…'
  if(!reduced)dot.animate([{transform:'translateX(0)'},{transform:'translateX(112px)'}],{direction:'alternate',duration:500,iterations:6,easing:'ease-in-out'})
  try{
   const start=performance.now()
   do{
    const ts=await new Promise(resolve=>requestAnimationFrame(resolve))
    if(document.hidden||!frames.isConnected||!$('dialog').open)return
    stamps.push(ts)
   }while(performance.now()-start<3000)
   const gaps=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b)
   const p95=gaps[Math.floor(gaps.length*.95)]
   frames.textContent=stamps.length>=10?Math.round(1000*gaps.length/(stamps.at(-1)-stamps[0]))+' frames/s · 95% of intervals within '+p95.toFixed(1)+' ms. This measures the interface. Incoming video speed appears during calls.':'Too few frames. Try again.'
  }finally{bar.remove();sample.disabled=false}
 },'option')
 d.append(el('h3','','Display performance'),sample,frames)
 d.append(el('h3','','Test a background call'),el('p','','Use Wi-Fi on one phone and mobile data on the other. Enable Call alerts on the receiver, return Home and lock the screen. Call from the other phone. Check both directions for sound and video. Do not force-stop Vynk.'))
 d.append(el('p','','For HD, choose Automatic on both phones. Encrypted HTTPS skips TURN. Video requests up to 720p at 60 fps. Actual quality depends on the camera, codec, connection and receiving phone. Enable Data Saver on supported devices to reduce usage. Automatic tries WebRTC first.'))
 d.append(el('p','','The server temporarily buffers encrypted packets. Caller identities and encryption keys are not independently verified.'))
}
function relayPreference(){return localStorage.getItem('cc-route')||'auto'}
const previousList=renderList
renderList=function(){
 previousList()
 if(!user)return
 if(tab==='settings'||tab==='calls')$('list').prepend(setting('Call alerts',navigator.userAgent.includes('ConnectChatAndroid/')?'Ring while the app is closed':'Receive calls when this tab is closed',alertSettings),setting('Call connection','Check TURN or choose a call route',mediaSettings))
}
const previousSideMenu=$('sideMenu').onclick
$('sideMenu').onclick=()=>{previousSideMenu();$('dialogContent').append(btn('Call alerts',alertSettings),btn('Call connection',mediaSettings))}
const alertButton=btn('Set up call alerts',alertSettings,'profileSwitch call-alert-link')
$('emptyStart').after(alertButton)
const quickAlert=btn('Call alerts',alertSettings,'quick-alert')
document.querySelector('.side-foot').append(quickAlert)
const relayScreen=el('img','relay-frame')
relayScreen.alt='Incoming video';relayScreen.hidden=true
$('remoteVideo').after(relayScreen)
const unmute=btn('Play audio',()=>audioRetry(call))
unmute.hidden=true;$('callButtons').prepend(unmute)
const statusLine=el('div','call-detail')
$('callText').after(statusLine)
const qualityLine=el('div','call-detail')
qualityLine.hidden=true;statusLine.after(qualityLine)
// A display replaces the outbound camera. Voice calls reserve a video sender without opening a camera.
const shareButton=btn('Share screen',toggleDisplay,'share-screen')
shareButton.id='shareScreen';shareButton.hidden=true
$('endCall').before(shareButton)
const shareNote=el('div','share-note')
shareNote.setAttribute('role','status');shareNote.hidden=true
$('callButtons').before(shareNote)
const nativeDisplay=navigator.userAgent.includes('VynkScreen/1')
// Keep voice independent from hidden video and display-track changes.
const callSound=document.createElement('audio')
callSound.id='callAudio'
callSound.autoplay=true
$('callOverlay').append(callSound)
const routeBridge=navigator.userAgent.includes('VynkRoute/1')
function callIssue(c,stage,error){
 console.warn('vynk.call',{stage,kind:c.kind,transport:c.relay?'https':'rtc',
  state:c.pc?.connectionState||'new',reason:error?.name||'unknown',status:error?.status})
}
function audioRetry(c){
 if(!c||call!==c||c.ending||c.held)return
 callSound.muted=false;callSound.volume=1
 const context=c.relay?c.audio:null
 if(!context&&!callSound.srcObject)return
 unmute.hidden=false
 const attempt=++c.playAttempt
 const play=context?context.resume():callSound.play()
 play.then(()=>{
  if(call===c&&attempt===c.playAttempt)unmute.hidden=context?context.state==='running':!callSound.paused
 }).catch(e=>{
  if(call!==c||attempt!==c.playAttempt)return
  callIssue(c,'playback',e)
  unmute.hidden=false
  statusLine.textContent='Audio paused. Tap Play audio and check your output device.'
 })
}
callSound.onplaying=()=>{if(call&&!call.relay&&!callSound.paused)unmute.hidden=true}
callSound.onpause=()=>{if(call&&callSound.paused&&!call.held&&!call.relay&&callSound.srcObject)unmute.hidden=false}
function resumeMedia(){
 const c=call
 if(!c||document.hidden||!c.started||c.ending)return
 if(c.offlineSince&&navigator.onLine){
  clearTimeout(c.disconnected);c.disconnected=null;c.offlineSince=0
  checkConnection(c)
 }
 if(c.held)return
 if(c.relay?c.audio?.state!=='running':callSound.paused)audioRetry(c)
 if(routeBridge&&!c.routeStarted){c.routeStarted=true;routeCall(c,'start')}
 else if(c.routeStarted)routeCall(c,'status')
 if(!c.relay&&['failed','disconnected'].includes(c.pc.connectionState)&&!c.disconnected)c.pc.onconnectionstatechange?.()
 keepScreen(c)
}
document.addEventListener('visibilitychange',resumeMedia)
window.addEventListener('online',resumeMedia)
navigator.connection?.addEventListener?.('change',resumeMedia)
window.addEventListener('pageshow',resumeMedia)
async function keepScreen(c){
 if(!navigator.wakeLock||document.hidden||c.lockPending||c.screenLock||call!==c)return
 c.lockPending=true
 try{
  const lock=await navigator.wakeLock.request('screen')
  if(call!==c||c.ending){await lock.release();return}
  c.screenLock=lock
  lock.addEventListener('release',()=>{if(c.screenLock===lock)c.screenLock=null})
 }catch(e){callIssue(c,'wake',e)}finally{c.lockPending=false}
}
function routeCall(c,mode){
 if(!routeBridge||!c||call!==c)return
 const state=prompt('ConnectChat.audio',mode)
 if(!state){
  if(mode==='start')c.routeStarted=false
  if(mode!=='end'&&mode!=='status')toast('Output unavailable. Check the connected audio device.')
  return
 }
 if(mode==='end')return
 speakerButton.hidden=false
 speakerButton.title=state==='speaker'?'Using speaker':state==='earpiece'?'Using earpiece':'Using system audio device'
 speakerButton.textContent=state==='speaker'?'Use earpiece':'Use speaker'
 speakerButton.setAttribute('aria-pressed',String(state==='speaker'))
 if(mode==='earpiece'||mode==='speaker'){
  clearTimeout(c.routeCheck)
  c.routeCheck=setTimeout(()=>{if(call===c)routeCall(c,'status')},500)
 }
}
const speakerButton=btn('Use speaker',()=>routeCall(call,speakerButton.getAttribute('aria-pressed')==='true'?'earpiece':'speaker'),'audio-route')
const holdButton=btn('Hold',()=>{
 const c=call
 if(!c?.started||c.selecting||c.switching)return
 c.held=!c.held
 if(c.held){stopDisplay(c);unmute.hidden=true}
 for(const track of c.stream.getTracks()){
  if(c.held){track.beforeHold=track.enabled;track.enabled=false}
  else track.enabled=track.beforeHold
 }
 callSound.muted=c.held
 if(c.output)c.output.gain.value=c.held?0:1
 holdButton.textContent=c.held?'Resume':'Hold'
 holdButton.setAttribute('aria-pressed',String(c.held))
 for(const button of [$('toggleMic'),$('toggleCam'),shareButton,flipButton])button.disabled=c.held
 if(!c.held)audioRetry(c)
},'hold-call')
const flipButton=btn('Flip camera',async()=>{
 const c=call
 if(!c?.started||c.display||c.held||c.switching||c.selecting||c.restoring)return
 const old=c.stream.getVideoTracks()[0]
 const facing=(old.getSettings().facingMode||c.facing||'user')==='user'?'environment':'user'
 let next
 c.switching=true;flipButton.disabled=shareButton.disabled=true
 try{
  const replacement=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{exact:facing},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:navigator.connection?.saveData?30:60,max:60}}})
  next=replacement.getVideoTracks()[0]
  if(call!==c||!next)return
  next.enabled=old.enabled
  if(!c.relay)await c.screenSender.replaceTrack(next)
  if(call!==c)return
  c.cameraFPS=next.getSettings?.().frameRate||30
  c.stream.removeTrack(old);c.stream.addTrack(next);old.stop();c.facing=facing;next=null
  if(!c.relay)await applyCameraPlan(c,c.videoLevel||0)
  if(c.senderMovie){c.senderMovie.stop();c.senderMovie=startMovie(c)}
 }catch(e){callIssue(c,'flip',e);if(call===c)toast('Cannot switch cameras. Check camera access or use another device.')}
 finally{next?.stop();c.switching=false;if(call===c){flipButton.disabled=false;displayControls(c)}}
},'flip-camera')
for(const b of [speakerButton,holdButton,flipButton]){
 b.hidden=true;$('endCall').before(b)
}
async function callCapture(c,options){
 try{
  try{return await navigator.mediaDevices.getUserMedia(options)}
  catch(e){
   if(!['OverconstrainedError','ConstraintNotSatisfiedError'].includes(e.name)||call!==c)throw e
   callIssue(c,'constraints',e)
   return await navigator.mediaDevices.getUserMedia({audio:true,video:!!options.video})
  }
 }catch(e){
  callIssue(c,'capture',e)
  const devices=options.video?'microphone and camera':'microphone'
  throw Error(e.name==='NotAllowedError'?'Allow '+devices+' in app or site settings, then retry.':'Check your '+devices+', close other calling apps and retry.')
 }
}
function displayControls(c){
 if(call!==c)return
 shareButton.hidden=!c.started||!c.remoteDisplay
 shareButton.disabled=!!(c.selecting||c.held||c.switching||c.restoring)
 flipButton.hidden=!c.started||c.kind!=='video'||!!c.display
 holdButton.hidden=!c.started
 shareButton.textContent=c.selecting?'Choosing…':c.display?'Stop sharing':'Share screen'
 shareButton.classList.toggle('sharing',!!c.display)
 $('toggleCam').hidden=c.kind!=='video'||!!c.display||!!c.incoming
 $('callOverlay').classList.toggle('presenting',!!c.remoteScreen)
 $('localVideo').hidden=c.kind!=='video'||!!c.display||!!c.incoming
 if(!c.relay)$('remoteVideo').hidden=c.kind!=='video'&&!c.remoteScreen
 shareNote.textContent=[c.selecting?'Choose a screen to share':c.display?(c.relay&&c.receipts?(c.display.confirmed?'Screen received':'Sharing · Waiting for confirmation'):'You are sharing your screen'):'',c.remoteScreen?c.name+' is sharing':''].filter(Boolean).join(' · ')
 shareNote.hidden=!shareNote.textContent
 if(c.relay&&c.started)relayTiming(c)
}
function screenChannel(c,ch){
 if(ch.label!=='vynk-display')return
 c.displayChannel=ch
 ch.onmessage=e=>{
  if(call!==c||c.relay||!['on','off'].includes(e.data))return
  c.remoteScreen=e.data==='on';displayControls(c)
  if(c.remoteScreen){$('remoteVideo').play().catch(e=>callIssue(c,'screen-play',e));watchRemote(c)}
  else if(c.kind==='voice'){qualityLine.hidden=true;clearTimeout(c.stall)}
 }
 ch.onclose=()=>{if(call===c&&!c.relay){c.remoteScreen=false;displayControls(c)}}
}
function stopDisplay(c){
 const d=c.display
 if(!d)return
 c.display=null
 if(d.key)try{prompt('ConnectChat.screen',d.key)}catch{}
 clearTimeout(d.timer);clearTimeout(d.receiptTimeout)
 d.track?.stop();d.preview?.pause()
 if(d.preview)d.preview.srcObject=null
 if(call!==c||c.ending)return
 const done=()=>{
  c.restoring=false
  if(call!==c||c.ending||c.display)return
  if(c.displayChannel?.readyState==='open')try{c.displayChannel.send('off')}catch(e){callIssue(c,'display-stop',e)}
  displayControls(c)
 }
 if(c.relay||!c.screenSender){done();return}
 c.restoring=true
 displayControls(c)
 return c.screenSender.replaceTrack(c.stream.getVideoTracks()[0]||null).catch(e=>{
  if(call===c&&!c.relay){callIssue(c,'restore-camera',e);toast('Could not restore camera. End the call and retry.')}
 }).finally(done)
}
async function nativeScreen(c,d){
 d.key=prompt('ConnectChat.screen','start')
 if(!d.key)throw Error('Screen sharing unavailable')
 const canvas=el('canvas'),g=canvas.getContext('2d',{alpha:false})
 const frame=async()=>{
  const r=await fetch('/screen-frame.jpg',{headers:{'X-Screen-Grant':d.key},cache:'no-store',redirect:'error'})
  if(!r.ok)throw Error('Sharing stopped')
  if(r.status===204)return false
  const stamp=r.headers.get('X-Vynk-Frame')
  if(stamp&&stamp===d.stamp&&Date.now()-d.lastDraw<850){
   await r.body?.cancel().catch(()=>{})
   d.static=true;return true
  }
  d.static=!!stamp&&stamp===d.stamp;d.stamp=stamp
  const blob=await r.blob()
  if(call!==c||c.display!==d)return false
  if(c.relay&&!d.lean&&blob.size>2&&blob.size<=(c.shortPackets?27000:35000)){
   const jpeg=new Uint8Array(await blob.arrayBuffer())
   if(jpeg[0]===255&&jpeg[1]===216){d.jpeg=jpeg;d.lastDraw=Date.now();return true}
  }
  const image=await createImageBitmap(blob)
  try{
   if(c.display!==d||call!==c)return false
   if(c.relay){
    const jpeg=snapshot(image,canvas,g,c.shortPackets?27000:35000,d.lean)
    if(!jpeg)return false
    d.jpeg=jpeg;d.lastDraw=Date.now();return true
   }
   if(canvas.width!==image.width||canvas.height!==image.height){canvas.width=image.width;canvas.height=image.height}
   g.drawImage(image,0,0);d.lastDraw=Date.now();return true
  }finally{image.close()}
 }
 const deadline=Date.now()+60000
 while(!await frame()){
  if(c.display!==d||call!==c||Date.now()>deadline)throw Error('Screen selection cancelled')
  await new Promise(done=>setTimeout(done,180))
 }
 const tick=async()=>{
  if(c.display!==d)return
  try{if(!await frame()&&Date.now()-d.lastDraw>4000)throw Error('Capture interrupted');if(c.display===d)d.timer=setTimeout(tick,d.static?230:c.relay?155:80)}
  catch{if(c.display===d)stopDisplay(c)}
 }
 d.timer=setTimeout(tick,c.relay?160:95)
 return c.relay?null:canvas.captureStream(10)
}
async function toggleDisplay(){
 const c=call
 if(!c||!c.started||c.selecting||c.held||c.switching||c.restoring||!c.remoteDisplay)return
 if(c.display)return stopDisplay(c)
 if(!nativeDisplay&&!navigator.mediaDevices?.getDisplayMedia)throw Error('Use the updated Android app or a desktop browser to share.')
 if(!c.relay&&(!c.screenSender||c.displayChannel?.readyState!=='open'))throw Error('Waiting for the call connection. Try again shortly.')
 const d=c.display={sent:new Map()}
 c.selecting=true;displayControls(c)
 try{
  const stream=nativeDisplay?await nativeScreen(c,d):await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:15,max:20}},audio:false})
  if(call!==c||c.display!==d){stream?.getTracks().forEach(t=>t.stop());return}
  if(!stream&&c.relay&&d.jpeg)return
  d.track=stream.getVideoTracks()[0]
  if(!d.track)throw Error('No video was selected')
  d.track.contentHint='detail'
  d.track.onended=()=>{if(c.display===d)stopDisplay(c)}
  if(c.relay){
   d.preview=el('video');d.preview.muted=true;d.preview.playsInline=true;d.preview.srcObject=stream
   await d.preview.play()
  }else{
   await c.screenSender.replaceTrack(d.track)
   if(c.display===d&&call===c)c.displayChannel.send('on')
  }
 }catch(e){
  if(c.display===d)stopDisplay(c)
  if(e.message==='Sharing stopped'||e.message==='Screen selection cancelled')return
  if(call===c)throw e.name==='NotAllowedError'?Error('Sharing cancelled or denied. Choose a screen to retry.'):e
 }finally{c.selecting=false;displayControls(c)}
}

function receivedFrame(c,w,h,presented){
 if(!c||call!==c||!w||!h||(c.kind==='voice'&&!c.remoteScreen))return
 const now=performance.now()
 if(!c.meter||c.meter.w!==w||c.meter.h!==h){
  c.meter={w,h,start:now,n:0}
  qualityLine.hidden=false;qualityLine.textContent='Receiving '+w+' × '+h
 }
 const m=c.meter
 m.n+=presented&&m.last?Math.max(0,presented-m.last):1
 m.last=presented
 if(now-m.start>=1500){
  const fps=Math.round(1000*(m.n-1)/(now-m.start))
  qualityLine.textContent='Receiving '+w+' × '+h+' · '+fps+' fps'
  m.start=now;m.n=1
 }
 clearTimeout(c.stall)
 c.stall=setTimeout(()=>{if(call===c){if(c.relay&&c.remoteScreen){relayScreen.hidden=true;relayScreen.removeAttribute('src')}qualityLine.textContent=c.remoteScreen?'Waiting for shared screen…':'Waiting for video…';c.meter=null}},2500)
}
relayScreen.addEventListener('load',()=>{
 if(!relayScreen.hidden&&call?.relay&&call.remoteScreen)call.loadedSeq=call.loadingSeq
 if(!relayScreen.hidden&&call?.relay)receivedFrame(call,relayScreen.naturalWidth,relayScreen.naturalHeight)
})
function watchRemote(c){
 const video=$('remoteVideo')
 if(!video.requestVideoFrameCallback||c.watching)return
 c.watching=true
 const update=(time,meta)=>{
  if(call!==c||c.relay)return
  receivedFrame(c,meta.width,meta.height,meta.presentedFrames)
  c.remoteFrame=video.requestVideoFrameCallback(update)
 }
 c.remoteFrame=video.requestVideoFrameCallback(update)
}

let serverOffset=0
const originalAPI=api
api=async function(path,body,transfer){
 const result=await originalAPI(path,body,transfer)
 if(path.startsWith('state?')){
  serverOffset=(result.serverTime||Date.now())-Date.now()
  if(location.search.includes('calls=1')){
   history.replaceState(null,'','/')
   setTimeout(()=>{if(user)setTab('calls')},0)
  }
  const c=call
  if(c&&!c.incoming&&result.calls.some(x=>x.id===c.id&&['declined','missed','ended'].includes(x.state))){endLocal();toast('Call ended')}
  if(c?.incoming&&!c.accepting&&result.calls.some(x=>x.id===c.id&&x.state!=='ringing')){endLocal();clearAlert()}
 }
 return result
}
function pack64(data){
 if(data.toBase64)return data.toBase64()
 let str=''
 for(let i=0;i<data.length;i+=4096)str+=String.fromCharCode(...data.subarray(i,i+4096))
 return btoa(str)
}
function unpack64(data){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data)
 const s=atob(data),bytes=new Uint8Array(s.length)
 for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i)
 return bytes
}
async function initMediaKey(c){
 c.route=relayPreference()
 if(c.route==='direct'||c.route==='relay')return
 if(!window.AudioWorkletNode||!window.AudioContext){c.route='auto';return}
 c.vp=c.kind==='video'&&await supportsMovie()
 c.hd=c.vp&&await supportsMovie(hdOptions)
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey'])
 c.privateKey=pair.privateKey
 c.share=pack64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))
 if(c.route==='auto'&&(recentlyUnreachable()||(c.remotePrefersRelay&&c.remoteShare)))c.fastFallback=true
}
async function bindMediaKey(c,share){
 if(!c.privateKey||!share)return
 const publicKey=await crypto.subtle.importKey('raw',unpack64(share),{name:'ECDH',namedCurve:'P-256'},false,[])
 c.mediaKey=await crypto.subtle.deriveKey({name:'ECDH',public:publicKey},c.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 c.privateKey=null
}
const aad=(id,from,seq)=>new TextEncoder().encode(JSON.stringify([id,from,seq]))
async function sealPacket(c,seq,plain){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(c.id,user.id,seq)},c.mediaKey,plain)
 const frame=new Uint8Array(12+body.byteLength);frame.set(iv);frame.set(new Uint8Array(body),12)
 return pack64(frame)
}
async function openPacket(c,{seq,packet}){
 const data=unpack64(packet)
 return crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:aad(c.id,c.other,seq)},c.mediaKey,data.subarray(12))
}
function encodeFrame(parts,video){
 const count=parts.reduce((n,x)=>n+x.length,0)
 const frame=new Uint8Array(4+count*2+video.length)
 new DataView(frame.buffer).setUint32(0,count)
 let pos=4
 for(const part of parts){frame.set(new Uint8Array(part.buffer,part.byteOffset,part.byteLength),pos);pos+=part.byteLength}
 frame.set(video,pos)
 return frame
}
function decodeFrame(buffer){
 const n=new DataView(buffer).getUint32(0)
 if(n>9600||4+n*2>buffer.byteLength)throw Error('Bad call frame')
 return {pcm:new Int16Array(buffer,4,n),image:new Uint8Array(buffer,4+n*2)}
}
// Keep 36 KB for pictures and reserve the rest of each packet for audio and encryption.
function snapshot(local,canvas,ctx,budget,lean){
 const width=local.videoWidth??local.width,height=local.videoHeight??local.height
 if(local.readyState<2||!width||!height)return
 const size=Math.max(width,height)
 for(const [edge,q] of lean?[[320,.55],[240,.4]]:[[640,budget<10000 ? .57 : .75],[480,.53],[320,.46],[240,.38],[160,.35]]){
  const scale=Math.min(1,edge/size)
  const w=Math.round(width*scale),h=Math.round(height*scale)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.drawImage(local,0,0,w,h)
  const bytes=unpack64(canvas.toDataURL('image/jpeg',q).split(',')[1])
  if(bytes.length<=budget)return bytes
 }
}
function videoBatch(first,last){
 if(!first||!last)return last||first||new Uint8Array()
 const out=new Uint8Array(4+first.length+last.length)
 new DataView(out.buffer).setUint32(0,first.length)
 out.set(first,4);out.set(last,4+first.length)
 return out
}
// A negotiated batch carries 1–5 JPEGs. Keep one slot for every 60 ms of motion.
function motionBatch(images){
 if(images.length<2)return images[0]||new Uint8Array()
 const out=new Uint8Array(2+images.reduce((sum,j)=>sum+2+j.length,0))
 out[0]=77;out[1]=images.length
 const view=new DataView(out.buffer)
 let at=2
 for(const jpeg of images){
  view.setUint16(at,jpeg.length);out.set(jpeg,at+2);at+=jpeg.length+2
 }
 return out
}
function motionFrames(data){
 if(data[0]!==77||data[1]<2||data[1]>5||data.length>36000)return []
 const view=new DataView(data.buffer,data.byteOffset,data.length),frames=[]
 let at=2
 for(let i=0;i<data[1];i++){
  if(at+2>data.length)return []
  const size=view.getUint16(at);at+=2
  if(size<4||at+size>data.length||data[at]!==255||data[at+1]!==216)return []
  frames.push(data.subarray(at,at+size));at+=size
 }
 return at===data.length?frames:[]
}
function playMotion(c,frames,show){
 if(!frames.length)return
 const now=performance.now(),step=(c.shortPackets?180:c.fastMedia?230:300)/frames.length
 // Absorb small arrival variations. Drop stale pictures after a delayed response.
 const queue=c.pictureQueue||(c.pictureQueue=[])
 let due=queue.length?queue[queue.length-1].due+step:now+55
 if(due-now>175){queue.length=0;due=now}
 for(const jpeg of frames){queue.push({jpeg,due});due+=step}
 const paint=()=>{
  if(call!==c||!queue.length)return
  const time=performance.now()
  while(queue.length>1&&queue[1].due<=time)queue.shift()
  if(queue[0].due<=time+2)show(queue.shift().jpeg)
  if(queue.length)c.nextPicture=setTimeout(paint,Math.max(1,queue[0].due-performance.now()))
 }
 clearTimeout(c.nextPicture);paint()
}
// VP8 on capable peers. Each encrypted batch begins with a fresh key frame.
const movie=el('canvas','relay-frame')
movie.hidden=true;relayScreen.after(movie)
const movieCtx=movie.getContext('2d',{alpha:false})
const vpOptions={codec:'vp8',width:640,height:360,bitrate:440000,framerate:30,latencyMode:'realtime'}
const hdOptions={...vpOptions,width:1280,height:720,bitrate:680000}
async function supportsMovie(config=vpOptions){
 try{
  return !!(movieCtx&&window.MediaStreamTrackProcessor&&window.VideoEncoder&&window.VideoDecoder&&
   (await VideoDecoder.isConfigSupported({codec:'vp8',codedWidth:config.width,codedHeight:config.height})).supported&&
   (await VideoEncoder.isConfigSupported(config)).supported)
 }catch{return false}
}
function moviePacket(parts){
 const n=parts.length,size=parts.reduce((s,x)=>s+2+x.length,2)
 if(!n||n>12||size>36000||parts[0][0]&1)return
 const out=new Uint8Array(size),view=new DataView(out.buffer)
 out[0]=86;out[1]=n
 let pos=2
 for(const part of parts){
  view.setUint16(pos,part.length);out.set(part,pos+2);pos+=2+part.length
 }
 return out
}
function splitMovie(bytes,hd=false){
 if(bytes[0]!==86||bytes.length>36000||!bytes[1]||bytes[1]>12)return []
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),parts=[]
 let pos=2
 for(let i=0;i<bytes[1];i++){
  if(pos+2>bytes.length)return []
  const size=view.getUint16(pos);pos+=2
  if(size<3||pos+size>bytes.length)return []
  const part=bytes.subarray(pos,pos+size)
  if(!i&&(part[0]&1))return []
  if(!(part[0]&1)){
   if(size<10||part[3]!==157||part[4]!==1||part[5]!==42)return []
   const w=view.getUint16(pos+6,true)&16383,h=view.getUint16(pos+8,true)&16383
   if(!w||!h||Math.max(w,h)>(hd?1280:640)||Math.min(w,h)>(hd?720:640))return []
  }
  parts.push(part);pos+=size
 }
 return pos===bytes.length?parts:[]
}
function cameraProfile(w,h,allowHD){
 if(!w||!h)return vpOptions
 const edge=Math.max(w,h),short=Math.min(w,h)
 const hd=allowHD&&edge>=1280&&short>=720
 const scale=Math.min(1,(hd?1280:640)/edge,(hd?720:640)/short)
 return {...(hd?hdOptions:vpOptions),width:2*Math.floor(w*scale/2),height:2*Math.floor(h*scale/2)}
}
function startMovie(c){
 const track=c.stream.getVideoTracks()[0]
 let reader,encoder,key=true,paused=false,closed=false
 const pending=new Map()
 let batch={parts:[],bytes:0}
 const stop=()=>{
  if(closed)return
  closed=true
  reader?.cancel().catch(()=>{})
  if(encoder&&encoder.state!=='closed')encoder.close()
  pending.clear()
 }
 try{
  const {width,height,frameRate}=track.getSettings()
  const high=cameraProfile(width,height,c.hd&&c.remoteHD)
  const low=cameraProfile(width,height,false)
  // A relay batch can carry at most twelve dependent pictures.
  const cadence=c.shortPackets?180:c.fastMedia?230:300
  high.framerate=low.framerate=Math.min(frameRate||30,Math.floor(12000/cadence))
  let profile=high,congestedUntil=0,overflow=0
  const reduce=()=>{congestedUntil=performance.now()+12000}
  encoder=new VideoEncoder({error:stop,output:chunk=>{
   const group=pending.get(chunk.timestamp)
   pending.delete(chunk.timestamp)
   if(closed||!group||group.finished)return
   if(chunk.type!=='key'&&!group.parts.length)return
   if(group.bytes+chunk.byteLength>(c.shortPackets?27970:35970)||group.parts.length>=12){
    group.finished=true
    if(++overflow>=2)reduce()
    return
   }
   const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data)
   group.parts.push(data);group.bytes+=data.length
  }})
  encoder.configure(profile)
  reader=new MediaStreamTrackProcessor({track,maxBufferSize:1}).readable.getReader()
  ;(async()=>{
   while(!closed&&call===c){
    const {value,done}=await reader.read()
    if(done)break
    try{
     if(!closed&&!paused&&!c.display&&call===c&&encoder.encodeQueueSize<3){
      if(key){
       const next=performance.now()<congestedUntil?low:high
       if(next!==profile){encoder.configure(next);profile=next}
      }
      pending.set(value.timestamp,batch)
      encoder.encode(value,{keyFrame:key});key=false
     }
    }finally{value.close()}
   }
  })().catch(stop)
  return {stop,async take(lean){
   const group=batch
   batch={parts:[],bytes:0}
   paused=false;key=true
   if(closed)return
   if(lean||group.parts.length<3)reduce()
   // The encoder can still be emitting the previous packet when a new key frame starts.
   // Wait only for that packet, with a deadline so voice never waits for a stalled encoder.
   try{
    if(pending.size&&!group.parts.length){
     await Promise.race([encoder.flush(),new Promise(resolve=>setTimeout(resolve,35))])
    }
   }catch{stop();return}
   group.finished=true
   for(const [stamp,owner] of pending)if(owner===group)pending.delete(stamp)
   if(group.parts.length>=7)overflow=0
   if(!closed)return moviePacket(group.parts)
  },get active(){return !closed&&!paused}}
 }catch{stop()}
}
function stopMovie(c){
 clearTimeout(c.paintMovie)
 c.due=0
 c.film=[]
 if(c.decoder&&c.decoder.state!=='closed')c.decoder.close()
 c.decoder=null;movie.hidden=true
}
function drawMovie(c,frame){
 if(call!==c)return
 if(movie.width!==frame.displayWidth||movie.height!==frame.displayHeight){
  movie.width=frame.displayWidth;movie.height=frame.displayHeight
 }
 movieCtx.drawImage(frame,0,0)
 receivedFrame(c,movie.width,movie.height)
 relayScreen.hidden=true;movie.hidden=false
}
function receiveMovie(c,bytes){
 const parts=splitMovie(bytes,c.hd&&c.remoteHD)
 if(!parts.length)return
 clearTimeout(c.nextPicture);c.pictureQueue=[]
 try{
  if(!c.decoder){
   c.film=[];c.videoClock=0;c.due=0
   const decoder=c.decoder=new VideoDecoder({error:()=>{if(c.decoder===decoder)stopMovie(c)},output:frame=>{
    try{if(call===c&&c.decoder===decoder)drawMovie(c,frame)}finally{frame.close()}
   }})
   decoder.configure({codec:'vp8',optimizeForLatency:true})
  }
  // Pace compressed pictures. Release each decoded surface before requesting the next.
  const now=performance.now()
  if(!c.due||c.due<now-20)c.due=now+(c.shortPackets?42:75)
  if(c.due-now>240){c.film=[];c.due=now+40}
  for(const data of parts){
   c.film.push({data,due:c.due,step:Math.round(1000*(c.shortPackets?180:c.fastMedia?230:300)/parts.length)})
   c.due+=(c.shortPackets?180:c.fastMedia?230:300)/parts.length
  }
  const paint=()=>{
   if(call!==c||!c.decoder)return
   try{
    while(c.film.length&&c.film[0].due<=performance.now()+1){
     const {data,step}=c.film.shift()
     c.decoder.decode(new EncodedVideoChunk({type:data[0]&1?'delta':'key',timestamp:c.videoClock,data}))
     c.videoClock+=step
    }
    if(c.film.length)c.paintMovie=setTimeout(paint,Math.max(1,c.film[0].due-performance.now()))
   }catch{stopMovie(c)}
  }
  clearTimeout(c.paintMovie);paint()
 }catch{stopMovie(c)}
}
function showPictures(c,image){
 if(image[0]===86&&c.vp&&c.remoteVp)return receiveMovie(c,image)
 if(c.decoder)stopMovie(c)
 const show=jpeg=>{
  if(call!==c||jpeg[0]!==255||jpeg[1]!==216)return
  relayScreen.hidden=false;relayScreen.src='data:image/jpeg;base64,'+pack64(jpeg)
 }
 if(c.motion&&image[0]===77)return playMotion(c,motionFrames(image),show)
 if(c.pictureQueue)c.pictureQueue.length=0
 clearTimeout(c.nextPicture)
 if(image[0]===255)return show(image)
 if(!c.pairs||image.length<8)return
 const split=4+new DataView(image.buffer,image.byteOffset,4).getUint32(0)
 if(split<6||split>image.length-2)return
 show(image.subarray(4,split))
 c.nextPicture=setTimeout(()=>show(image.subarray(split)),150)
}
function displayPacket(c,buffer,seq){
 if(call!==c)return
 let {pcm,image}=decodeFrame(buffer)
 const audio=c.audio
 // A receipt is encrypted with the media and only refers to this sharing session.
 if(c.receipts&&image[0]===82&&image.length>=5){
  const ack=new DataView(image.buffer,image.byteOffset+1,4).getUint32(0),d=c.display
  image=image.subarray(5)
  if(d?.sent.has(ack)&&ack>(d.ack||0)){
   const sample=Math.max(1,performance.now()-d.sent.get(ack))
   d.roundTrip=d.confirmed?d.roundTrip*.7+sample*.3:sample
   d.ack=ack
   if(!d.confirmed){d.confirmed=true;displayControls(c)}
   clearTimeout(d.receiptTimeout)
   d.receiptTimeout=setTimeout(()=>{if(call===c&&c.display===d){d.confirmed=false;displayControls(c)}},3500)
  }
 }
 if(c.remoteDisplay&&image[0]===83){
  if(!c.remoteScreen){clearTimeout(c.nextPicture);clearTimeout(c.stall);c.meter=null;relayScreen.hidden=true;relayScreen.removeAttribute('src');qualityLine.hidden=false;qualityLine.textContent='Waiting for shared screen…';c.remoteScreen=true;stopMovie(c);displayControls(c)}
  if(image.length>1){
   c.loadingSeq=seq
   showPictures(c,image.subarray(1))
  }
 }else{
  if(c.remoteScreen){clearTimeout(c.stall);c.meter=null;c.remoteScreen=false;relayScreen.hidden=true;relayScreen.removeAttribute('src');qualityLine.hidden=true;displayControls(c)}
  if(image.length&&c.kind==='video')showPictures(c,image)
 }
 if(pcm.length){
  const buf=audio.createBuffer(1,pcm.length,16000),out=buf.getChannelData(0)
  for(let i=0;i<pcm.length;i++)out[i]=pcm[i]/32768
  if(c.playAt>audio.currentTime+.36)return
  const src=audio.createBufferSource();src.buffer=buf;src.connect(c.output)
  c.playAt=c.playAt>audio.currentTime?c.playAt:audio.currentTime+.06
  src.start(c.playAt);c.playAt+=buf.duration
 }
}
async function compatibility(c,announce=true){
 if(call!==c||c.relay)return
 if(!c.mediaKey){if(c.pc?.connectionState==='failed')stopFailed(c);return}
 stopDisplay(c);c.remoteScreen=false
 clearRestart(c);c.relay=true;clearInterval(c.bandwidth);clearInterval(c.duration)
  c.playAttempt++;callSound.pause();callSound.srcObject=null
 // Fall back to a lighter camera workload only after transport pressure is sustained.
 c.mediaPressure=0
 if(!c.fastFallback&&c.turnUnreachable&&!c.hasRelay&&c.route==='auto'&&c.pc.iceGatheringState==='complete')pauseRelayRetry()
 try{
  // A slow acknowledgement must not keep the microphone and video exchange waiting.
  if(announce)void sendSignal(c,{type:'fallback'}).catch(()=>{})
  // Both peers also have a connection timer. A lost hint must not abort the HTTPS path.
  if(call!==c)return
  clearTimeout(c.retry701);clearTimeout(c.connectTimer);clearTimeout(c.disconnected)
  c.pc.onconnectionstatechange=null;c.pc.ontrack=null;c.pc.close()
  $('remoteVideo').srcObject=null;$('remoteVideo').hidden=true;unmute.hidden=true
  $('callText').textContent='Connecting over HTTPS…'
  statusLine.textContent='Encrypted HTTPS'
  const audio=c.audio=new AudioContext()
  c.output=audio.createGain();c.output.gain.value=c.held?0:1;c.output.connect(audio.destination)
  audio.onstatechange=()=>{if(call===c&&!c.held)unmute.hidden=audio.state==='running'}
  if(audio.state!=='running')audioRetry(c)
  await audio.audioWorklet.addModule('/audio.js')
  if(call!==c)return
  const input=audio.createMediaStreamSource(c.stream),capture=new AudioWorkletNode(audio,'call-pcm')
  input.connect(capture);capture.connect(audio.destination)
  const samples=[]
  capture.port.onmessage=e=>{samples.push(e.data);if(samples.length>20)samples.shift()}
  c.capture=capture;c.input=input
  const canvas=el('canvas'),ctx=canvas.getContext('2d'),local=$('localVideo')
  let seq=0,after=0,inflight=0,last=Date.now(),started=false
  if(c.vp&&c.remoteVp)c.senderMovie=startMovie(c)
  const slots=c.kind!=='video'?1:c.motion?(c.shortPackets?4:5):c.pairs?2:1
  const imageBudget=c.shortPackets?28000:36000
  let pictures=[],tick=0,slowUntil=0,remaining=imageBudget-12
  const exchange=async()=>{
   if(call!==c)return
   const lean=navigator.connection?.saveData||Date.now()<slowUntil||inflight>=2
   tick++
   if(!c.display&&!c.senderMovie?.active&&c.kind==='video'&&inflight<3&&(!lean||tick===slots)){
    try{
     const budget=lean?imageBudget:Math.floor(remaining/(slots+1-tick))
     const jpeg=snapshot(local,canvas,ctx,budget,lean)
     if(jpeg){
      if(lean)pictures=[]
      pictures.push(jpeg);remaining-=jpeg.length
     }
    }catch{} // Camera failures must never delay microphone packets.
   }
   if(tick<slots)return
   const batch=pictures
   pictures=[];tick=0;remaining=imageBudget-12
   if(call!==c)return
   if(Date.now()-last>18000)return stopFailed(c)
   if(inflight>=3)return
   inflight++
   const current=++seq,sentAt=Date.now()
   try{
    const audioParts=samples.splice(0)
    if(c.held||!c.stream.getAudioTracks()[0]?.enabled)audioParts.length=0
    let video
    const presenting=c.display
    if(presenting?.preview||presenting?.jpeg){
     presenting.lean=!!lean
     let pic=presenting.jpeg
     if(!pic)try{pic=snapshot(presenting.preview,canvas,ctx,c.shortPackets?27000:35000,lean)}catch{}
     if(pic){
      // Keep the audio and encrypted sharing flag active on still screens.
      const old=presenting.lastPic
      if(old&&Date.now()-presenting.lastPicTime<880&&old.length===pic.length&&(old===pic||pic.every((b,i)=>old[i]===b)))pic=null
      else{presenting.lastPic=pic;presenting.lastPicTime=Date.now()}
     }
     if(pic&&c.receipts){
      presenting.sent.set(current,performance.now())
      if(presenting.sent.size>32)presenting.sent.delete(presenting.sent.keys().next().value)
     }
     video=new Uint8Array(1+(pic?.length||0));video[0]=83
     if(pic)video.set(pic,1)
    }else video=await c.senderMovie?.take(!!lean)
    if(call!==c)return
    if(presenting!==c.display)video=new Uint8Array()
    if(!video&&c.senderMovie&&!batch.length&&(!c.senderMovie.active||current%4===1)){
     try{const jpeg=snapshot(local,canvas,ctx,imageBudget,lean);if(jpeg)batch.push(jpeg)}catch{}
    }
    if(!video)video=c.motion?motionBatch(batch):videoBatch(batch[0],batch[1])
    if(c.receipts&&c.loadedSeq){
     const wrapped=new Uint8Array(5+video.length)
     wrapped[0]=82;new DataView(wrapped.buffer).setUint32(1,c.loadedSeq);wrapped.set(video,5);video=wrapped
    }
    const packet=await sealPacket(c,current,encodeFrame(audioParts,video))
    if(call!==c)return
    const response=await fetch('/api/media',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({callId:c.id,seq:current,after,packet}),signal:AbortSignal.timeout(5000)})
    if(Date.now()-sentAt>550||!response.ok)slowUntil=Date.now()+2500
    if(c.kind==='video'&&!c.display&&call===c){
     const track=c.stream.getVideoTracks()[0]
     const pressure=lean||Date.now()-sentAt>420
     c.mediaPressure=pressure?Math.min(6,Math.max(0,c.mediaPressure)+1):Math.max(-30,Math.min(0,c.mediaPressure)-1)
     if(!c.adjusting&&track?.applyConstraints&&((c.mediaPressure>=3&&!c.lighter)||(c.mediaPressure<=-24&&c.lighter))){
      const low=!c.lighter
      c.adjusting=true
      track.applyConstraints({width:{ideal:low?640:1280},height:{ideal:low?360:720},frameRate:{ideal:navigator.connection?.saveData?30:60}}).then(()=>{
       if(call!==c)return
       c.lighter=low
       if(c.senderMovie){c.senderMovie.stop();c.senderMovie=startMovie(c)}
      }).catch(()=>{}).finally(()=>{c.adjusting=false;c.mediaPressure=0})
     }
    }
    if(!response.ok){
     if(response.status===403){
      const result=await response.json().catch(()=>null)
      if(call!==c)return
      if(result?.error==='Inactive call'){endLocal();toast('Call ended');return}
     }
     if([403,401].includes(response.status))stopFailed(c)
     return
    }
    const {packets}=await response.json()
    // Resume with recent speech after a network stall.
    for(const frame of packets.slice(-2)){
     if(frame.seq<=after||call!==c)continue
     const buffer=await openPacket(c,frame)
     if(frame.seq<=after||call!==c)continue
     after=frame.seq;last=Date.now()
     displayPacket(c,buffer,frame.seq)
     if(!started){started=true;connected(c)}
    }
   }catch(e){if(!c.reportedExchange){callIssue(c,'exchange',e);c.reportedExchange=true}slowUntil=Date.now()+5000}finally{inflight--}
  }
  const cadence=c.shortPackets?180:c.kind==='voice'||c.fastMedia?230:300
  // For an active VP8 encoder there is nothing to sample between packets.
  const pump=()=>{
   if(call!==c)return
   const full=c.display||c.senderMovie?.active
   if(full)tick=slots-1
   exchange()
   c.exchange=setTimeout(pump,full?cadence:cadence/slots)
  }
  c.exchange=setTimeout(pump,c.senderMovie?.active?cadence:cadence/slots)
 }catch(error){callIssue(c,'fallback-setup',error);stopFailed(c)}
}
function relayTiming(c){
 const d=c.display
 const timing=d?.confirmed?' · Screen round trip '+Math.round(d.roundTrip)+' ms':''
 statusLine.textContent='Encrypted HTTPS'+timing
}
function connected(c){
 if(call!==c)return
 clearTimeout(c.retry701);clearTimeout(c.connectTimer);clearTimeout(c.disconnected)
 c.started=c.started||Date.now();displayControls(c);keepScreen(c)
 if(c.kind==='video'&&!c.relay&&c.videoLevel==null)applyCameraPlan(c,navigator.connection?.saveData?1:0)
 const update=()=>{if(c.relay)relayTiming(c);const s=Math.floor((Date.now()-c.started)/1000);$('callText').textContent=(c.held?'On hold · ':'Connected · ')+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
 update();clearInterval(c.duration);c.duration=setInterval(update,1000)
}
function stopFailed(c){
 if(call!==c)return
 endLocal();sendSignal(c,{type:'hangup'}).catch(()=>{});toast('Call disconnected. Check your network and retry.')
}
// Only the original caller creates a restart offer. Keep the established
// peer, senders, audio sink and call ID, and allow one bounded recovery.
function clearRestart(c){
 clearTimeout(c.restartTimer);c.restartTimer=null
 c.recovering=false;c.waitingForRestart=false
}
function rtcActive(c){return call===c&&!!c.pc&&!c.ending&&!c.relay&&c.pc.signalingState!=='closed'}
function recoveryFailed(c,error){
 if(!rtcActive(c))return
 callIssue(c,'ice-restart',error)
 clearRestart(c)
 if(c.mediaKey)compatibility(c)
 else stopFailed(c)
}
function recoveryDeadline(c){
 c.recovering=true
 clearTimeout(c.restartTimer)
 c.restartTimer=setTimeout(()=>{
  if(!rtcActive(c))return
  if(c.pc.connectionState==='connected'&&c.pc.signalingState==='stable'){clearRestart(c);connected(c)}
  else recoveryFailed(c,Error('restart timeout'))
 },11000)
}
async function restartCall(c){
 if(!rtcActive(c)||c.recovering||!c.started||!c.restartCapable)return
 recoveryDeadline(c)
 try{
  if(c.offer){
   // A request identifies the last completed round so a delayed request
   // cannot create another negotiation after simultaneous network changes.
   await sendSignal(c,{type:'restart-request',previous:c.round||''})
   return
  }
  const pc=c.pc
  if(pc.signalingState!=='stable')throw Error('Peer is not stable')
  const round=crypto.randomUUID()
  c.sent=false;c.outIce.length=0;c.inIce.length=0
  c.round=round;c.waitingForRestart=true
  const offer=await pc.createOffer({iceRestart:true})
  if(!rtcActive(c))return
  await pc.setLocalDescription(offer)
  if(!rtcActive(c))return
  await sendSignal(c,{type:'restart-offer',round,sdp:pc.localDescription.toJSON()})
  if(rtcActive(c))await flush(c)
 }catch(e){recoveryFailed(c,e)}
}
async function restartSignal(c,v){
 if(!rtcActive(c)||!c.restartCapable)return
 const pc=c.pc
 try{
  if(v.type==='restart-request'){
   if(!c.offer&&v.previous===(c.round||''))await restartCall(c)
   return
  }
  if(v.type==='restart-offer'){
   if(!c.offer||c.round===v.round||pc.signalingState!=='stable')return
   recoveryDeadline(c)
   c.sent=false;c.outIce.length=0;c.inIce.length=0;c.round=v.round
   await pc.setRemoteDescription(v.sdp)
   if(!rtcActive(c))return
   await pc.setLocalDescription(await pc.createAnswer())
   if(!rtcActive(c))return
   await sendSignal(c,{type:'restart-answer',round:c.round,sdp:pc.localDescription.toJSON()})
  }else if(v.type==='restart-answer'){
   if(c.offer||!c.waitingForRestart||v.round!==c.round||pc.signalingState!=='have-local-offer')return
   await pc.setRemoteDescription(v.sdp)
   c.waitingForRestart=false
  }else return
  if(!rtcActive(c))return
  await flush(c)
  if(pc.connectionState==='connected'&&pc.signalingState==='stable')clearRestart(c)
 }catch(e){recoveryFailed(c,e)}
}
function checkConnection(c){
 if(!rtcActive(c)||!['disconnected','failed'].includes(c.pc.connectionState))return
 if(!navigator.onLine){
  c.offlineSince ||= Date.now()
  if(Date.now()-c.offlineSince>=15000){stopFailed(c);return}
  $('callText').textContent='Offline. Waiting for network…'
  clearTimeout(c.disconnected)
  c.disconnected=setTimeout(()=>checkConnection(c),1000)
  return
 }
 c.offlineSince=0
 if(!c.started||!c.restartCapable){recoveryFailed(c,Error('lost transport'));return}
 if(!c.recovering)restartCall(c)
}

function monitor(c){
 if(c.relay||call!==c)return
 if(c.mediaKey&&(c.route==='compat'||c.fastFallback||c.remotePrefersRelay))return compatibility(c)
 if(c.pc.connectionState==='connected')return connected(c)
 if(c.mediaKey)statusLine.textContent='Trying WebRTC. HTTPS fallback is available.'
 // Once all paths have finished gathering, do not wait for a failed TURN timeout.
 const retry=()=>{
  if(call!==c||c.relay||!c.mediaKey||c.route!=='auto'||c.hasRelay||(c.hasCandidate&&!c.turnUnreachable)||c.retry701||c.pc.iceGatheringState!=='complete'||c.pc.connectionState==='connected')return
  clearTimeout(c.retry701)
  c.retry701=setTimeout(()=>{
   if(call===c&&!c.relay&&!c.hasRelay&&c.pc.connectionState!=='connected')compatibility(c)
  },c.hasCandidate?4000:900)
 }
 c.connectTimer=setTimeout(()=>{if(c.pc.connectionState!=='connected'&&call===c&&!c.relay)c.mediaKey?compatibility(c):stopFailed(c)},c.route==='relay'?25000:12000)
 c.retryListener=retry
 c.pc.addEventListener('icegatheringstatechange',retry)
 c.pc.addEventListener('icecandidateerror',retry)
 retry()
}
function cleanMedia(c){
 clearRestart(c);clearTimeout(c.routeCheck);c.inIce.length=c.outIce.length=0
 clearInterval(c.bandwidth)
 c.ending=true
 if(c.routeStarted)routeCall(c,'end')
 for(const b of [speakerButton,holdButton,flipButton])b.hidden=true
 c.screenLock?.release().catch(e=>callIssue(c,'release',e))
 c.playAttempt++;callSound.pause();callSound.srcObject=null
 if(c.audio)c.audio.onstatechange=null
 if(c.displayChannel)c.displayChannel.onmessage=c.displayChannel.onclose=null
 if(c.capture)c.capture.port.onmessage=null
 if(c.pc){
  c.pc.ontrack=c.pc.onconnectionstatechange=c.pc.onicecandidate=c.pc.onicecandidateerror=c.pc.ondatachannel=null
  for(const event of ['icegatheringstatechange','icecandidateerror'])if(c.retryListener)c.pc.removeEventListener(event,c.retryListener)
 }
 c.remoteStream?.getTracks().forEach(t=>{t.onended=t.onunmute=null;t.stop()})
 stopDisplay(c);c.displayChannel?.close()
 $('callOverlay').classList.remove('presenting')
 shareNote.hidden=shareButton.hidden=true
 clearTimeout(c.stall);qualityLine.hidden=true;qualityLine.textContent=''
 if(c.remoteFrame)$('remoteVideo').cancelVideoFrameCallback?.(c.remoteFrame)
 c.senderMovie?.stop();stopMovie(c)
 clearAlert()
 clearTimeout(c.retry701);clearTimeout(c.connectTimer);clearTimeout(c.disconnected);clearInterval(c.duration);clearTimeout(c.exchange);clearTimeout(c.nextPicture)
 c.capture?.disconnect();c.input?.disconnect();c.audio?.close().catch(()=>{})
 statusLine.textContent='';relayScreen.hidden=true;relayScreen.removeAttribute('src');unmute.hidden=true
}
// Capture and WebRTC do the pacing. Observe the transport every 2.5 s,
// alongside the browser's own congestion controller, only on an active camera.
function videoPlan(fps,level){
 const maxBitrate=(fps>36?[4800000,2100000,950000,460000]:[3000000,1500000,750000,380000])[level]
 const maxFramerate=Math.max(1,Math.min(Math.floor(fps||30),[60,30,24,15][level]))
 return {maxBitrate,maxFramerate,scaleResolutionDownBy:[1,1.5,2,3][level]}
}
function bandwidthStep(level,good,rate,loss,rtt,reason,ceiling){
 // Chrome may report bandwidth when it is complying with our own maxBitrate.
 // Trust measured capacity first. A repeated hint alone must not compound caps.
 const hint=reason==='bandwidth'&&!(rate>0)
 const limited=loss>.05||rtt>.38||reason==='cpu'||(hint&&level===0)||rate>0&&rate<ceiling*.70
 if(limited)return [Math.min(3,level+1),0]
 if(hint||loss>.018||rtt>.24||rate>0&&rate<ceiling*1.3)return [level,0]
 return good>=2?[Math.max(0,level-1),0]:[level,good+1]
}
// Older WebViews can reject optional sender hints. Retry with bitrate only.
async function applyCameraPlan(c,level){
 if(!rtcActive(c)||c.display||c.switchingPlan||!c.screenSender?.getParameters)return
 const sender=c.screenSender,track=sender.track,plan=videoPlan(c.cameraFPS,level)
 c.switchingPlan=true
 try{
  for(const simple of [false,true]){
   if(!rtcActive(c)||c.display||sender.track!==track)return
   const p=sender.getParameters()
   if(p.encodings?.length!==1)return
   if(simple)p.encodings[0].maxBitrate=plan.maxBitrate
   else{
    p.degradationPreference='maintain-framerate'
    Object.assign(p.encodings[0],plan)
   }
   try{await sender.setParameters(p);c.videoLevel=level;return}
   catch(e){if(simple)throw e}
  }
 }catch(e){if(!c.planError){c.planError=true;callIssue(c,'video-plan',e)}}
 finally{c.switchingPlan=false}
}
function watchBandwidth(c){
 if(c.bandwidth||c.kind!=='video'||!c.screenSender||!c.pc?.getStats)return
 let busy=false,good=0
 c.bandwidth=setInterval(async()=>{
  if(busy||call!==c||c.display||c.held||c.switching||c.relay||!c.screenSender.track?.enabled||c.pc.connectionState!=='connected')return
  busy=true
  try{
   const stats=await c.pc.getStats()
   let out,remote,pair
   for(const stat of stats.values()){
    if(stat.type==='outbound-rtp'&&stat.kind==='video')out=stat
    if(stat.type==='remote-inbound-rtp'&&stat.kind==='video')remote=stat
    if(stat.type==='transport'&&stat.selectedCandidatePairId)pair=stats.get(stat.selectedCandidatePairId)
   }
   if(!out||call!==c||c.display||c.relay)return
   const level=c.videoLevel||0
   const [target,progress]=bandwidthStep(level,good,pair?.availableOutgoingBitrate||0,remote?.fractionLost||0,pair?.currentRoundTripTime||remote?.roundTripTime||0,out.qualityLimitationReason,videoPlan(c.cameraFPS,level).maxBitrate)
   good=progress
   const next=Math.max(navigator.connection?.saveData?1:0,target)
   if(c.videoLevel===next)return
   await applyCameraPlan(c,next)
  }catch(e){if(!c.statsError){c.statsError=true;callIssue(c,'video-stats',e)}}finally{busy=false}
 },2500)
}
const originalShow=showCall
showCall=function(c,incoming=false){
 pauseVoice()
 if($('dialog').open)closeDialog()
 originalShow(c,incoming)
 for(const id of ['toggleMic','toggleCam'])$(id).setAttribute('aria-pressed','false')
 $('callAvatar').dataset.photo=''
 portrait($('callAvatar'),c.name,chats.find(x=>x.other?.id===c.other)?.other?.photo)
 shareButton.hidden=true;shareNote.hidden=true
 $('callOverlay').classList.toggle('video-mode',c.kind==='video'&&!incoming)
 statusLine.textContent=incoming?'Accept to share your '+(c.kind==='video'?'camera and microphone':'microphone'):''
 $('localVideo').hidden=incoming||c.kind!=='video'
 $('remoteVideo').hidden=incoming||c.kind!=='video'
}
const originalEnd=endLocal
endLocal=function(){if(call)cleanMedia(call);originalEnd()}
peer=async function(c){
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Calling requires a browser with microphone access')
 c.playAttempt=0
 callSound.volume=1;callSound.muted=false
 $('remoteVideo').muted=true
 holdButton.textContent='Hold';holdButton.setAttribute('aria-pressed','false')
 for(const button of [$('toggleMic'),$('toggleCam'),flipButton,shareButton])button.disabled=false
 await initMediaKey(c).catch(()=>{c.route='auto'})
 if(call!==c)throw Error('Call ended')
 const localOnly={servers:[]}
 const ice=(c.route==='compat'||c.fastFallback)?localOnly:api('ice',{target:c.other}).catch(error=>({...localOnly,error}))
 const stream=await callCapture(c,{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:{ideal:1},latency:{ideal:.02}},video:c.kind==='video'?{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:navigator.connection?.saveData?30:60,max:60},facingMode:'user'}:false})
 if(call!==c){stream.getTracks().forEach(t=>t.stop());throw Error('Call ended')}
 c.stream=stream
 if(routeBridge){c.routeStarted=true;routeCall(c,'start')}
 $('localVideo').srcObject=stream
 const {servers,error,relayStatus}=await ice
 if(error||relayStatus)callIssue(c,'ice-service',error||{name:relayStatus})
 if(error&&(error.status===403||error.status===401||c.route==='relay'))throw error
 if(call!==c)throw Error('Call ended')
 const requireRelay=c.route==='relay'
 if(requireRelay&&!servers.some(s=>[s.urls].flat().some(u=>/^turns?:/.test(u))))throw Error('No TURN credentials available. Select Automatic in Call connection.')
 const pc=c.pc=new RTCPeerConnection({iceServers:servers,iceTransportPolicy:requireRelay?'relay':'all'})
 pc.onicecandidateerror=e=>{
  if(e.errorCode===701&&/^turns?:/i.test(e.url||''))c.turnUnreachable=true
 }
 if(!c.offer){
  if(c.kind==='voice'&&pc.addTransceiver)c.screenSender=pc.addTransceiver('video',{direction:'sendrecv'}).sender
  if(pc.createDataChannel)screenChannel(c,pc.createDataChannel('vynk-display'))
 }else pc.ondatachannel=e=>screenChannel(c,e.channel)
 for(const track of stream.getTracks()){
  const sender=pc.addTrack(track,stream)
  if(track.kind==='audio'){
   try{
    const opts=sender.getParameters()
    if(opts.encodings?.length){opts.encodings[0].priority='high';opts.encodings[0].networkPriority='high';await sender.setParameters(opts)}
   }catch{}
   continue
  }
  c.screenSender=sender
  try{track.contentHint='motion'}catch{}
  c.cameraFPS=track.getSettings?.().frameRate||30
  try{
   // Keep all negotiated codecs available. Prefer hardware-friendly H.264 on Android
   // and VP8 on desktop to reduce encode load in two-way calls.
   const transceiver=pc.getTransceivers?.().find(x=>x.sender===sender)
   const codecs=window.RTCRtpReceiver?.getCapabilities?.('video')?.codecs
   if(transceiver?.setCodecPreferences&&codecs){
    const order=/Android/i.test(navigator.userAgent)?['video/h264','video/vp8']:['video/vp8','video/h264']
    const rank=codec=>{const n=order.indexOf(codec.mimeType.toLowerCase());return n<0?2:n}
    transceiver.setCodecPreferences([...codecs].sort((a,b)=>rank(a)-rank(b)))
   }
  }catch{}
  await applyCameraPlan(c,navigator.connection?.saveData?1:0)
  if(call!==c)throw Error('Call ended')
 }
 pc.ontrack=e=>{
  if(call!==c||c.relay)return
  const remote=c.remoteStream||(c.remoteStream=new MediaStream())
  if(!remote.getTracks().includes(e.track))remote.addTrack(e.track)
  if(e.track.kind==='audio'){
   const previous=callSound.srcObject?.getAudioTracks()[0]
   if(previous!==e.track){
    if(previous){previous.onunmute=previous.onended=null;remote.removeTrack(previous)}
    callSound.srcObject=new MediaStream([e.track])
   }
   audioRetry(c)
   e.track.onunmute=()=>{if(call===c&&!c.relay&&callSound.paused)audioRetry(c)}
   e.track.onended=()=>{if(call===c&&!c.relay){callIssue(c,'audio-ended');c.mediaKey?compatibility(c):stopFailed(c)}}
  }else $('remoteVideo').srcObject=new MediaStream([e.track])
  if(e.track.kind==='audio'&&'jitterBufferTarget' in e.receiver)try{e.receiver.jitterBufferTarget=40}catch{}
  if(c.kind==='video'){
   watchRemote(c)
   // Smooth small variations in packet arrival without asking audio to wait on video.
   if(e.track.kind==='video'&&'jitterBufferTarget' in e.receiver){
    try{e.receiver.jitterBufferTarget=45}catch{}
   }
  }
  if(e.track.kind==='video')$('remoteVideo').play().catch(e=>callIssue(c,'video-play',e))
 }
 pc.onicecandidate=e=>{
  if(!e.candidate||call!==c||c.relay)return
  c.hasCandidate=true
  if(e.candidate.type==='relay'){c.hasRelay=true;clearTimeout(c.retry701)}
  if(!c.sent)c.outIce.push(e.candidate.toJSON())
  else sendSignal(c,{type:'ice',candidate:e.candidate.toJSON()}).catch(()=>{})
 }
 pc.onconnectionstatechange=()=>{
  if(call!==c||c.relay)return
  if(pc.connectionState==='connected'){
   clearTimeout(c.disconnected);c.disconnected=null;c.offlineSince=0
   if(c.recovering&&!c.waitingForRestart&&pc.signalingState==='stable')clearRestart(c)
   if(callSound.paused&&callSound.srcObject)audioRetry(c)
   if(c.hasRelay)resetRelayRetry()
   statusLine.textContent='WebRTC'
   pc.getStats().then(stats=>{
    if(call!==c||c.relay)return
    for(const t of stats.values())if(t.type==='transport'&&t.selectedCandidatePairId){
     const pair=stats.get(t.selectedCandidatePairId)
     if(pair){
      const local=stats.get(pair.localCandidateId),remote=stats.get(pair.remoteCandidateId)
      const url=local?.url||''
      const provider=url.includes('.expressturn.com:')?'ExpressTURN':url.includes('.metered.')?'Metered':'TURN relay'
      statusLine.textContent='WebRTC · '+(local?.candidateType==='relay'?provider:remote?.candidateType==='relay'?'Remote TURN relay':'Direct')
     }
    }
   }).catch(()=>{})
   connected(c);watchBandwidth(c)
  }
  if(pc.connectionState==='disconnected'||pc.connectionState==='failed'){
   callIssue(c,'connection');clearInterval(c.duration);$('callText').textContent='Reconnecting…'
   clearTimeout(c.disconnected)
   c.disconnected=setTimeout(()=>checkConnection(c),pc.connectionState==='failed'?700:2200)
  }
 }
 return pc
}
const basicSend=sendSignal
sendSignal=async function(c,p){
 if(p.type==='hangup'||p.type==='decline'){
  // Local media is already closed. Retry only the original call and account.
  const owner=user?.id,epoch=generation
  const original={id:c.id,kind:c.kind,other:c.other}
  for(const delay of [0,350,1200]){
   if(delay)await new Promise(done=>setTimeout(done,delay))
   if(!owner||user?.id!==owner||generation!==epoch)return
   try{return await basicSend(original,p)}
   catch(error){
    if(error.status===409&&delay)return
    if(delay===1200||error.status&&error.status<500)throw error
   }
  }
 }
 if(p.type==='ice'){
  if(c.round)p={...p,round:c.round}
  try{return await basicSend(c,p)}
  catch(e){
   if(call!==c||c.relay)return
   callIssue(c,'local-ice',e)
   if(e.status&&e.status<500)return
   await new Promise(resolve=>setTimeout(resolve,250))
   if(call===c&&!c.relay)await basicSend(c,p).catch(err=>callIssue(c,'local-ice-retry',err))
   return
  }
 }
 if(!['offer','answer'].includes(p.type))return basicSend(c,p)
 const owner=user?.id,epoch=generation
 p={...p,attempt:crypto.randomUUID(),share:c.share,restartV1:true,displayV1:true,receiptV1:true,media180:true,fastMedia:true,vp:c.vp,hd:c.hd,motion:true,pairs:true,compat:c.route==='compat'||!!c.fastFallback}
 try{await basicSend(c,p)}
 catch(error){
  if(error.status&&error.status<500||call!==c||generation!==epoch||user?.id!==owner)throw error
  // Reuse the same description and attempt ID on one transient transport failure.
  await new Promise(done=>setTimeout(done,350))
  if(call!==c||generation!==epoch||user?.id!==owner)throw error
  if(p.type==='offer'&&c.answered)return
  await basicSend(c,p)
 }
}
const priorReceive=receiveSignal
receiveSignal=async function(s){
 const v=s.payload
 if(v.type==='offer'){
  const summary=calls.find(x=>x.id===v.callId)
  const age=Date.now()+serverOffset-s.created
  if(summary?.state!=='ringing'||age>55000||call?.id===v.callId)return
  await priorReceive({...s,created:Date.now()})
  if(call?.id===v.callId){
   const c=call
   c.remoteShare=v.share;c.restartCapable=v.restartV1===true;c.shortPackets=v.media180===true;c.receipts=v.receiptV1===true;c.fastMedia=v.fastMedia===true;c.remoteDisplay=v.displayV1===true;c.remotePrefersRelay=v.compat;c.pairs=v.pairs===true;c.motion=v.motion===true;c.remoteVp=v.vp===true;c.remoteHD=v.hd===true
   clearTimeout(c.timer)
   c.timer=setTimeout(()=>{if(call===c&&!c.accepting){endLocal();toast('Missed call')}},Math.max(1000,55000-age))
  }
  return
 }
 const c=call
 if(c&&v.callId===c.id&&s.sender===c.other){
  if(v.type==='fallback'){if(c.mediaKey&&c.stream)await compatibility(c,false);return}
  if(v.type?.startsWith('restart-'))return restartSignal(c,v)
  if(v.type==='ice'&&(c.relay||(v.round||'')!==(c.round||'')))return
  if(v.type==='answer'&&c.pc&&!c.offer){
   if(c.answered||c.relay)return
   c.answered=true;clearTimeout(c.timer)
   c.restartCapable=v.restartV1===true;c.shortPackets=v.media180===true;c.receipts=v.receiptV1===true;c.fastMedia=v.fastMedia===true;c.remoteDisplay=v.displayV1===true;c.remotePrefersRelay=v.compat;c.pairs=v.pairs===true;c.motion=v.motion===true;c.remoteVp=v.vp===true;c.remoteHD=v.hd===true
   $('callText').textContent='Connecting…'
   await bindMediaKey(c,v.share)
   if(call!==c)return
   await priorReceive(s)
   monitor(c);return
  }
 }
 return priorReceive(s)
}
$('acceptCall').onclick=action(async()=>{
 const c=call
 if(!c?.incoming||c.accepting)return
 c.accepting=true;clearTimeout(c.timer);stopCallTone(c);clearAlert();showCall(c)
 try{
  const pc=await peer(c)
  await bindMediaKey(c,c.remoteShare)
  if(call!==c)return
  await pc.setRemoteDescription(c.offer)
  if(c.kind==='voice'&&c.remoteDisplay){
   const video=pc.getTransceivers().find(t=>t.receiver.track.kind==='video')
   if(video){video.direction='sendrecv';c.screenSender=video.sender}
  }
  await pc.setLocalDescription(await pc.createAnswer())
  if(call!==c)return
  await sendSignal(c,{type:'answer',sdp:pc.localDescription.toJSON()})
  if(call!==c){await sendSignal(c,{type:'hangup'}).catch(()=>{});return}
  c.incoming=false;await flush(c);monitor(c)
 }catch(e){
  if(call===c){endLocal();if(e.status!==409)sendSignal(c,{type:'decline'}).catch(()=>{})}
  throw e
 }
})
window.addEventListener('pagehide',()=>{
 const c=call
 if(!c)return
 if(!c.incoming)fetch('/api/signal',{keepalive:true,method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({target:c.other,payload:{type:'hangup',callId:c.id,kind:c.kind}})}).catch(()=>{})
 endLocal()
})

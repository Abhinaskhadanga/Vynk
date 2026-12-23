'use strict';
const rawAPI=api;let ccIdentity=null,ccUid=null,ccKeyPromise=null;
async function initKeys(uid,registeredDevice){if(ccUid!==uid){clearOpened();ccUid=uid;ccIdentity=null;ccKeyPromise=null}if(!ccKeyPromise)ccKeyPromise=(async()=>{let k=await CCrypto.identity(uid);if(registeredDevice!==k.device)await rawAPI('keys/register',{device:k.device,jwk:k.jwk,owner:uid});if(ccUid!==uid)throw Error('Account changed.');ccIdentity=k;try{localStorage.setItem('cc-device',k.device)}catch{}return k})().catch(e=>{ccKeyPromise=null;throw e});return ccKeyPromise}
// The hosted client requires registered keys for every member before sending.
const encrypted=cid=>hosted||localStorage.getItem('cc-encrypt:'+user?.id+':'+cid)==='yes'
async function sealText(cid,text,structured=false){
 const owner=user.id,k=await initKeys(owner)
 const keys=await rawAPI('keys?cid='+encodeURIComponent(cid)+(hosted?'&complete=1':''))
 const c=chats.find(c=>c.id===cid)
 if(!keys.some(x=>x.uid===owner&&x.device===k.device)||(!hosted&&!c)||c&&!c.people.every(p=>keys.some(x=>x.uid===p.id)))throw Error('Every member must open Vynk to register a device first.')
 if(keys.length>250)throw Error('Too many devices in this chat.')
 const value=await CCrypto.seal(text,keys,structured?cid+':structured':cid)
 if(user?.id!==owner||ccIdentity!==k)throw Error('Account changed. Please retry.')
 if(value.length>160000)throw Error('Message too long.')
 return structured?'CC3:'+value.slice(4):value
}
async function protect(b){
 const {cid,attachment,poll}=b
 if(poll){
  const {options,question,multi}=poll
  if(!question||options.length<2||new Set(options.map(x=>x.toLowerCase())).size!==options.length)throw Error('Enter a question and at least two different options.')
  const body=await sealText(cid,JSON.stringify({poll}),true)
  return {...b,body,poll:{question:'Encrypted poll',options:options.map((_,i)=>String(i+1)),multi}}
 }
 if(attachment){
  const {data,name,mime}=attachment
  const sealed=await CCrypto.pack(data,cid)
  const body=await sealText(cid,JSON.stringify({file:{name,mime,key:sealed.key,iv:sealed.iv,photo:attachment.photo},caption:b.body||''}),true)
  return {...b,body,attachment:{name:'encrypted.bin',mime:'application/octet-stream',data:sealed.data}}
 }
 if(!b.body?.trim())throw Error('Message is empty.')
 return {...b,body:await sealText(cid,b.body)}
}
// Cache only a bounded number of opened records for this unlocked session.
const openedRecords=new Map()
const unavailableText='[Encrypted message unavailable on this device]'
function clearOpened(){openedRecords.clear()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearOpened()})
async function historyHash(s){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}
async function deviceCode(k){
 const raw=atob(await historyHash(JSON.stringify([k.device,k.jwk.x,k.jwk.y])))
 return Array.from(raw.slice(0,6),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('').toUpperCase()
}
const linkScope=(m,cid)=>'history-v1:'+cid+':'+m.id+':'+m.body.slice(0,4)
function openedText(m,k,cid){
 const src=m.linked||m.body
 const scope=m.linked?linkScope(m,cid):m.body.startsWith('CC3:')?cid+':structured':cid
 const id=JSON.stringify([k.device,scope,m.id])
 const cached=openedRecords.get(id)
 if(cached&&cached.src===src)return cached.pending
 const pending=window.VFast?VFast.open('CC2:'+src.slice(4),k,scope):CCrypto.open('CC2:'+src.slice(4),k,scope)
 if(src.length<24000){
  if(openedRecords.size>=220)openedRecords.delete(openedRecords.keys().next().value)
  openedRecords.set(id,{src,pending})
 }
 return pending
}
async function readBatch(rows,k){
 for(let i=0;i<rows.length;i+=12)await Promise.all(rows.slice(i,i+12).map(m=>readEnvelope(m,k,m.cid)))
}
async function linkedDevices(){
 const d=openDialog('Linked devices'),owner=user.id,g=generation
 const alive=()=>user?.id===owner&&g===generation&&!AppLock.locked()&&d.isConnected&&$('dialog').open&&d.contains(info)
 const info=el('p','','Preparing this device…')
 d.append(info)
 const k=await initKeys(owner),code=await deviceCode(k)
 if(!alive())return
 info.textContent='New messages sync automatically when you sign in on both devices. To bring older encrypted chats here, enter this code on the device that can already read them.'
 const badge=el('strong','device-code',code.match(/.{4}/g).join(' '))
 const input=el('input','device-target')
 input.placeholder='Other device code'
 input.setAttribute('aria-label','Other device code')
 input.maxLength=16;input.autocomplete='off';input.spellcheck=false
 const status=el('p','history-progress')
 status.setAttribute('role','status')
 const start=btn('Send older chats',async()=>{
  const entered=input.value.toUpperCase().replace(/[ -]/g,'')
  if(!/^[0-9A-F]{12}$/.test(entered)||entered===code){status.textContent='Enter the code displayed on your other device.';return}
  start.disabled=input.disabled=true
  try{
   const list=await rawAPI('my-devices')
   let target
   for(const device of list)if(await deviceCode(device)===entered)target=device
   if(!alive())return
   if(!target)throw Error('Code not found. Check that both devices use the same account.')
   const rooms=chats.slice()
   let sent=0,skipped=0
   for(const [index,c] of rooms.entries()){
    let before=''
    for(;;){
     if(!alive())return
     status.textContent='Chat '+(index+1)+' of '+rooms.length+' · '+sent+' sent'
     const page=await rawAPI('history?'+new URLSearchParams({chat:c.id,before,device:k.device}))
     for(let i=0;i<page.length;i+=24){
      const items=[]
      for(const m of page.slice(i,i+24)){
       if(!alive())return
       if(m.deleted||m.onceKind||!/^CC[23]:/.test(m.body))continue
       let original
       try{original=JSON.parse(m.body.slice(4))}catch{skipped++;continue}
       if(!Array.isArray(original?.w)||original.w.some(w=>w.d===target.device))continue
       const text=await openedText(m,k,c.id)
       if(text===unavailableText){skipped++;continue}
       const payload=await CCrypto.seal(text,[target],linkScope(m,c.id))
       items.push({id:m.id,payload,version:await historyHash(m.body)})
      }
      if(!alive())return
      if(items.length)sent+=(await rawAPI('device-history',{owner,device:target.device,items})).added
     }
     if(page.length<100)break
     before=page[0].id
    }
   }
   if(alive())status.textContent='Finished · '+sent+' new copies sent. '+(skipped?skipped+' unavailable on this device. ':'')+'Reopen the chat on your other device to refresh older pages.'
  }catch(e){if(alive())status.textContent=e.message+' You can retry safely.'}
  finally{start.disabled=input.disabled=false}
 },'primary')
 d.append(el('small','','This device · @'+user.handle),badge,el('h3','','Send history to another device'),
 el('p','','Only enter a code you see on your own phone or computer in Settings → Linked devices. This sends all accessible encrypted chats except view-once messages. Keep this window open until finished.'),input,start,status)
}
async function readEnvelope(m,k,cid){
 if(!/^CC[23]:/.test(m.body))return
 const structured=m.body.startsWith('CC3:')
 m.encrypted=true
 const text=k?await openedText(m,k,cid):'[Encrypted message]'
 delete m.linked
 if(!structured){m.body=text;return}
 try{
  const {file,caption,poll}=JSON.parse(text)
  if(poll){
   if(m.poll){
    if(poll.options.length!==m.poll.options.length||poll.multi!==m.poll.multi)throw Error()
    m.poll={...poll,votes:m.poll.votes}
   }
   m.body='Poll: '+poll.question+'\n'+poll.options.join('\n')
  }else{
   m.fileKey=file
   m.body=caption||''
   m.mime=String(file.mime||'').split(';')[0].toLowerCase()
   m.kind=/^image\/(png|jpeg|gif|webp)$/.test(m.mime)?'image':/^audio\/(webm|ogg|mpeg|wav|mp4)$/.test(m.mime)?'audio':/^video\/(mp4|webm)$/.test(m.mime)?'video':'file'
   m.name=String(file.name||'attachment').replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(-180)
   if(!m.body&&!m.cid)m.body=m.name
  }
 }catch{
  m.kind='text';m.name=null;m.poll=null;m.body='[Encrypted message unavailable on this device]'
 }
}
async function sealedBlob(m,progress,signal){
 const r=await fetch(apiPath('attachment/'+m.id),{signal})
 if(!r.ok)throw Error('Attachment unavailable. Check your connection and retry.')
 let data
 const limit=10485760+16
 if(progress&&r.body?.getReader){
  const reader=r.body.getReader(),chunks=[]
  const total=Number(r.headers.get('content-length'))||Number(m.fileKey.photo?.bytes)+16
  let received=0
  try{
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    received+=value.byteLength
    if(received>limit){await reader.cancel();throw Error('Attachment exceeds 10 MB.')}
    chunks.push(value)
    if(total>0)progress(Math.min(99,Math.round(100*received/total)))
   }
  }finally{reader.releaseLock()}
  data=await new Blob(chunks).arrayBuffer()
 }else data=await r.arrayBuffer()
 if(data.byteLength>limit)throw Error('Attachment exceeds 10 MB.')
 const file=await CCrypto.unpack(data,m.fileKey,m.cid,m.kind==='file'?'application/octet-stream':m.mime)
 progress?.(100)
 return file
}
function saveLink(a,m){
 a.href='#'
 a.onclick=action(async e=>{
  e.preventDefault();e.stopPropagation()
  if(a.dataset.saving)return
  const g=generation,label=a.textContent
  a.dataset.saving='true'
  try{
   const blob=await sealedBlob(m,n=>{a.textContent='Downloading '+n+'%'})
   if(g===generation&&!AppLock.locked())await Backup.writeFile(blob,m.name)
  }catch(e){a.textContent='Retry · '+label;throw e}
  finally{delete a.dataset.saving;if(a.textContent.startsWith('Downloading '))a.textContent=label}
 })
}
api=async function(p,b,transfer){
 if(p==='message'&&encrypted(b.cid))b=await protect(b)
 if(p==='action'&&b?.action==='edit'){
  const m=[...msgs,...older].find(m=>m.id===b.mid)
  if(!m||m.fileKey||m.poll||Timeline.unavailable(m))throw Error('This message cannot be edited.')
  if(m.encrypted||encrypted(m.cid))b={...b,body:await sealText(m.cid,b.body)}
 }
 const state=p.startsWith('state?'),history=p.startsWith('history?')||p.startsWith('collection?')
 let device=ccIdentity?.device
 if(hosted&&(state||history)){
  try{device||=localStorage.getItem('cc-device')}catch{}
  if(device)p+='&device='+encodeURIComponent(device)
 }
 const x=await rawAPI(p,b,transfer)
 if(state&&user&&user.id!==x.user.id){location.reload();throw Error("Account changed")}
 if(state){
  const k=await initKeys(x.user.id,x.registeredDevice).catch(()=>null)
  const last=x.chats.filter(c=>c.last).map(c=>Object.assign(c.last,{cid:c.id}))
  await readBatch([...last,...(x.messages||[]),...(x.pins||[])],k)
 }
 if(history)await readBatch(x,ccIdentity)
 return x
}
// Extend the existing settings and chat menus without replacing v1 functionality.
const baseList=renderList;renderList=function(){baseList();if(!user)return;if(tab==='settings')$('list').append(...(hosted?[setting('Linked devices','Sync older chats with your phone or laptop',linkedDevices)]:[setting('Linked devices','Create a one-time device link',pairDialog),setting('Phone verification','Link a phone number with an SMS code',()=>otpDialog(true)),setting('Push notifications','Enable browser notifications',pushDialog),setting('AI assistant','Ask a question; sent to configured AI provider',aiDialog)]),setting('Communities & channels','Organize groups and announcements',communitiesDialog));};
const baseMenu=$('chatMenu').onclick;$('chatMenu').onclick=()=>{baseMenu();let c=chat();if(!c)return;let d=$('dialogContent');d.append(btn('Disappearing messages · '+(c.expiry?({60:'1 minute',86400:'24 hours',604800:'7 days',7776000:'90 days'})[c.expiry]:'Off'),()=>{let dd=openDialog('Disappearing messages');dd.append(el('p','','Applies only to new messages. The timer starts when sent. Saved copies and screenshots can remain.'));for(let [v,label] of [[0,'Off'],[60,'1 minute'],[86400,'24 hours'],[604800,'7 days'],[7776000,'90 days']])dd.append(btn(label,async()=>{await api('expiry',{cid:c.id,seconds:v});closeDialog();await sync()}))}),hosted?btn('End-to-end encryption · On',privacy):btn((encrypted(c.id)?'Disable':'Enable')+' experimental text encryption',async()=>{if(!encrypted(c.id)){await initKeys(user.id);if(!confirm('Experimental encryption only covers text. The server supplies public keys; identity verification and forward secrecy are not implemented. Old messages and linked-device history may be unavailable. Continue?'))return}localStorage.setItem('cc-encrypt:'+user.id+':'+c.id,encrypted(c.id)?'no':'yes');closeDialog();toast('Text encryption preference changed')}));if(c.kind==='group')d.append(btn('Join group video room',()=>{closeDialog();return joinRoom(c)}));};
function otpDialog(link){let d=openDialog(link?'Verify your phone':'Sign in with verified phone'),n=el('input'),code=el('input');n.placeholder='+919876543210';n.type='tel';code.placeholder='SMS verification code';code.inputMode='numeric';d.append(el('p','','SMS delivery requires a configured provider. Link your phone from a signed-in account before using phone sign-in.'),n,btn('Send SMS code',async()=>{await api('otp/request',{phone:n.value});toast('SMS requested')},'primary'),code,btn('Verify code',async()=>{await api('otp/confirm',{phone:n.value,code:code.value});closeDialog();await sync()},'primary'))}
function pairDialog(){let d=openDialog('Link a device');d.append(el('p','','Anyone with this one-time link can sign in to your account. Use only on your own device. Expires in 2 minutes.'),btn('Generate secure link',async()=>{let r=await api('pair/create',{}),url=location.origin+'/#pair='+encodeURIComponent(r.token),a=el('input');a.value=url;a.readOnly=true;d.append(a,btn('Copy link',()=>navigator.clipboard.writeText(url)));let qr=await fetch('/api/pair/qr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:r.token})});if(qr.ok&&qr.headers.get('content-type')?.startsWith('image/')){let img=el('img');img.src=URL.createObjectURL(await qr.blob());img.width=220;img.alt='One-time device pairing QR code';d.append(img)}else d.append(el('p','','QR renderer not installed; use the link instead.'))},'primary'))}
async function pushDialog(){let d=openDialog('Push notifications');d.append(el('p','','Notifications contain no message contents. Requires HTTPS, VAPID keys and web-push installed.'),btn('Enable',async()=>{let cap=await api('capabilities');if(!cap.push)throw Error('Push provider is not configured');let permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Notification permission denied');let sw=await navigator.serviceWorker.ready;let k=cap.vapid.replace(/-/g,'+').replace(/_/g,'/');k+='='.repeat((4-k.length%4)%4);let sub=await sw.pushManager.getSubscription()||await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(k),c=>c.charCodeAt(0))});await api('push',{subscription:sub.toJSON()});toast('Notifications enabled');closeDialog()},'primary'))}
function aiDialog(){let d=openDialog('Vynk AI'),i=el('textarea'),out=el('div');i.placeholder='Ask anything';d.append(el('p','','Only the question you type here is sent to the AI provider. Do not include private information.'),i,btn('Ask AI',async()=>{out.textContent='Requesting response…';try{out.textContent=(await api('ai',{text:i.value})).text}catch(e){out.textContent=e.message}},'primary'),out)}
async function communitiesDialog(){let d=openDialog('Communities & channels'),name=el('input');name.placeholder='New community name';d.append(name,btn('Create community',async()=>{await api('communities/create',{name:name.value});await communitiesDialog()},'primary'),btn('Create announcement channel',()=>newConversation('channel')));for(let c of await api('communities')){d.append(el('h3','',c.name));for(let ch of c.chats)d.append(btn(ch.title,async()=>{closeDialog();await openChat(ch.id)}));if(c.owner===user.id)for(let ch of chats.filter(x=>x.owner===user.id&&['group','channel'].includes(x.kind)&&!c.chats.some(y=>y.id===x.id)))d.append(btn('Add '+ch.title,async()=>{await api('communities/add',{community:c.id,cid:ch.id});await communitiesDialog()}))}}
let authAlt=el('div');authAlt.append(btn('Sign in with phone',()=>otpDialog(false)),btn('Link from another device',()=>{let d=openDialog('Enter device link'),i=el('input');i.placeholder='Paste the link or token';d.append(i,btn('Link',async()=>{let token=i.value.includes('#pair=')?decodeURIComponent(i.value.split('#pair=')[1]):i.value.trim();await api('pair/redeem',{token});closeDialog();await sync()},'primary'))}));if(!hosted)$('authForm').after(authAlt);
if(!hosted&&location.hash.startsWith('#pair=')){let token=decodeURIComponent(location.hash.slice(6));history.replaceState(null,'',location.pathname);if(confirm('Sign in using the one-time device link?'))action(async()=>{await api('pair/redeem',{token});await sync()})()}
// Small-group peer-to-peer mesh: participants explicitly join the same room.
let room=null;async function roomSignal(target,payload){return api('room/signal',{room:room.id,target,payload})}
async function roomPeer(uid){if(room.peers.has(uid))return room.peers.get(uid);let r=room,pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]}),p={pc,ice:[],sent:false,out:[]};r.peers.set(uid,p);r.stream.getTracks().forEach(t=>pc.addTrack(t,r.stream));pc.ontrack=e=>{
 if(room!==r||r.peers.get(uid)!==p)return
 if(e.track.kind==='audio'){
  const audio=p.audio||(p.audio=el('audio'))
  audio.autoplay=true;audio.dataset.uid=uid
  if(!audio.isConnected)r.grid.append(audio)
  audio.srcObject=new MediaStream([e.track])
  audio.play().catch(()=>{if(room===r&&audio.paused){audio.controls=true;toast('Tap play for this participant to hear them.')}})
  return
 }
 if(!p.video){
  const v=p.video=el('video');v.autoplay=true;v.playsInline=true;v.muted=true
  v.dataset.uid=uid;v.srcObject=new MediaStream();r.grid.append(v)
 }
 const v=p.video
 if(!v.srcObject.getTracks().includes(e.track))v.srcObject.addTrack(e.track)
 v.play().catch(()=>{if(room===r&&v.paused){v.controls=true;toast('Tap play on the participant to enable sound.')}})
};pc.onicecandidate=e=>{if(e.candidate&&room===r){if(p.sent)roomSignal(uid,{type:'ice',candidate:e.candidate.toJSON()}).catch(()=>{});else p.out.push(e.candidate.toJSON())}};return p}
async function roomFlush(uid,p){p.sent=true;for(let candidate of p.out.splice(0))await roomSignal(uid,{type:'ice',candidate});if(p.pc.remoteDescription)for(let candidate of p.ice.splice(0))await p.pc.addIceCandidate(candidate).catch(()=>{})}
async function joinRoom(c){if(room||call)throw Error('End your current call first');let stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:24,max:30}},audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});try{let x=await api('room/join',{cid:c.id});let d=openDialog(c.title+' · group video room'),grid=el('div','room-grid'),v=el('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=stream;grid.append(v);room={id:x.room,stream,grid,peers:new Map()};let r=room;d.append(el('p','','Ask group members to join the same room from their chat menu. Maximum six participants.'),grid,btn('Leave room',async()=>{await leaveRoom();closeDialog()},'danger'));$('dialog').addEventListener('close',()=>{if(room===r)leaveRoom()},{once:true});r.timer=setInterval(()=>api('room/pulse',{room:r.id}).catch(()=>{if(room===r)leaveRoom()}),10000);for(let uid of x.people){let p=await roomPeer(uid);await p.pc.setLocalDescription(await p.pc.createOffer());await roomSignal(uid,{type:'offer',sdp:p.pc.localDescription.toJSON()});await roomFlush(uid,p)}}catch(e){stream.getTracks().forEach(t=>t.stop());await leaveRoom();throw e}}
async function leaveRoom(){
 const r=room
 if(!r)return
 room=null;clearInterval(r.timer)
 r.stream.getTracks().forEach(t=>t.stop())
 for(const p of r.peers.values()){
  p.pc.ontrack=p.pc.onicecandidate=null;p.pc.close()
  if(p.video)p.video.srcObject=null
  if(p.audio){p.audio.pause();p.audio.srcObject=null;p.audio.remove()}
 }
 await Promise.allSettled([...r.peers.keys()].map(target=>api('room/signal',{room:r.id,target,payload:{type:'leave'}})))
 await api('room/leave',{room:r.id}).catch(()=>{})
}
window.addEventListener('pagehide',()=>{if(room)leaveRoom()})
const baseReceive=receiveSignal;receiveSignal=async function(s){let v=s.payload;if(!v.type.startsWith('group-'))return baseReceive(s);if(!room||v.room!==room.id)return;let uid=s.sender;if(v.type==='group-leave'){const old=room.peers.get(uid)
 if(old){old.pc.ontrack=old.pc.onicecandidate=null;old.pc.close();room.peers.delete(uid)}
 for(const node of room.grid.querySelectorAll('[data-uid="'+CSS.escape(uid)+'"]')){node.pause();node.srcObject=null;node.remove()}
 return}let p=await roomPeer(uid);if(v.type==='group-offer'){await p.pc.setRemoteDescription(v.sdp);await p.pc.setLocalDescription(await p.pc.createAnswer());await roomSignal(uid,{type:'answer',sdp:p.pc.localDescription.toJSON()});await roomFlush(uid,p)}if(v.type==='group-answer'){await p.pc.setRemoteDescription(v.sdp);await roomFlush(uid,p)}if(v.type==='group-ice'){if(p.pc.remoteDescription)await p.pc.addIceCandidate(v.candidate).catch(()=>{});else if(p.ice.length<256)p.ice.push(v.candidate)}};

const baseShowAuth=showAuth;showAuth=function(){if(room)leaveRoom();ccIdentity=null;ccUid=null;ccKeyPromise=null;baseShowAuth()};

'use strict'
// A session-scoped, read-only snapshot. Never sets user, reports reads or authorizes actions.
window.VFast=(()=>{
 let worker,dead=false,sequence=0,tag='',owner='',preparing=true,selected=null,saveTimer,expiryTimer
 const waiting=new Map(),rooms=new Map(),avatars=new Map()
 let summary=[],revision=''
 function fail(){
  dead=true;worker?.terminate();worker=null
  for(const req of waiting.values())req.reject(Error('Worker unavailable'))
  waiting.clear()
 }
 function run(data,timeout=4500){
  return new Promise((resolve,reject)=>{
   if(dead)return reject(Error('Disabled'))
   if(!worker){
    worker=new Worker('/fast-worker.js?v=FAST_REVISION')
    worker.onerror=fail
    worker.onmessage=({data})=>{
     const req=waiting.get(data.id)
     if(req){waiting.delete(data.id);data.failed?req.reject(Error('Worker error')):req.resolve(data.value)}
    }
   }
   const id=++sequence
   const timer=setTimeout(()=>{waiting.delete(id);reject(Error('Worker timeout'))},timeout)
   waiting.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}})
   try{worker.postMessage({...data,id})}catch(e){waiting.delete(id);clearTimeout(timer);reject(e)}
  })
 }
 function erase(){
  if(tag)run({op:'erase',tag}).catch(()=>{})
  clearTimeout(saveTimer);clearTimeout(expiryTimer)
  rooms.clear();avatars.clear();tag=owner=revision='';summary=[];selected=null
 }
 function close(){
  document.documentElement.classList.remove('v-boot')
  preparing=false
  if(!$('app').classList.contains('v-local'))return
  $('app').classList.remove('v-local','chat-open')
  for(const e of document.querySelectorAll('[data-boot-inert]')){e.inert=false;delete e.dataset.bootInert}
  $('conversation').hidden=true;$('empty').hidden=false;$('compose').hidden=false
  $('messages').replaceChildren();$('list').replaceChildren()
  $('chatTitle').textContent=$('chatSubtitle').textContent=''
  for(const el of [$('chatAvatar'),$('railAvatar')]){el.replaceChildren();delete el.dataset.photo;delete el.dataset.label}
  paintChatStyle($('messages'),{})
 }
 function clear(){close();erase()}
 function bubbles(cid){
  const rows=rooms.get(cid)
  if(!rows?.length)return false
  const box=$('messages')
  const frag=document.createDocumentFragment()
  for(const m of rows){
   const article=el('article','bubble preview-bubble'+(m.mine?' mine':''))
   if(m.sender)article.append(el('div','sender',m.sender))
   article.append(el('div','body',m.text),el('span','meta',time(m.created)))
   frag.append(article)
  }
  box.replaceChildren(frag);box.scrollTop=box.scrollHeight
  return true
 }
 function localPortrait(node,name,key){
  portrait(node,name)
  if(key&&avatars.has(key)){
   const img=el('img','contact-photo')
   img.alt='';img.src=avatars.get(key);node.replaceChildren(img)
  }
 }
 function select(c){
  if(!preparing||AppLock.locked())return
  selected=c.id
  $('conversation').hidden=false;$('empty').hidden=true;$('compose').hidden=true
  $('chatTitle').textContent=c.title;$('chatSubtitle').textContent='Saved on this device · Syncing…'
  localPortrait($('chatAvatar'),c.title,c.photo)
  $('app').classList.add('chat-open')
  if(!bubbles(c.id))$('messages').replaceChildren(el('div','day','Syncing messages…'))
  let base={}
  try{base=cleanChatStyle(JSON.parse(localStorage.getItem('cc-chat-style:'+owner)||'{}'))}catch{}
  paintChatStyle($('messages'),base)
  individualStyle(owner,c.id).then(v=>{if(preparing&&selected===c.id&&v)paintChatStyle($('messages'),mergeStyle(base,cleanChatStyle(v)))}).catch(()=>{})
 }
 function preview(data){
  owner=data.owner;summary=data.summary
  for(const [id,list] of data.rooms)rooms.set(id,list)
  for(const [id,src] of data.avatars)avatars.set(id,src)
  if(!summary.length)return
  const app=$('app')
  app.classList.add('v-local')
  for(const n of app.querySelectorAll('.rail,#newChat,#sideMenu,#searchArea,#filters,.side-foot,#empty,.chat-head button:not(#back),#chatAvatar,#messages,.chat-title')){
   if(!n.inert){n.inert=true;n.dataset.bootInert=''}
  }
  $('auth').hidden=true;app.hidden=false
  localPortrait($('railAvatar'),data.name,data.photo)
  $('sectionTitle').textContent='Chats'
  $('list').replaceChildren(...summary.map(c=>{
   const r=row(c.title,c.text,c.created?time(c.created):'',c.unread,()=>select(c))
   localPortrait(r.querySelector('.avatar'),c.title,c.photo)
   return r
  }),el('div','v-sync','Saved on this device · Syncing…'))
  expiryTimer=setTimeout(()=>{if(preparing){clear();showAuth();sync()}},Math.max(0,data.until-Date.now()))
 }
 $('back').addEventListener('click',e=>{
  if(!preparing||!$('app').classList.contains('v-local'))return
  e.stopImmediatePropagation();selected=null;$('app').classList.remove('chat-open');$('conversation').hidden=true
 },true)
 // IndexedDB and SubtleCrypto perform the first read asynchronously, in parallel
 // with loading the worker. Avoid paying for a worker round trip on the critical path.
 async function readPreview(tag){
  const r=await new Promise((ok,no)=>{
   const req=indexedDB.open('vynk-launch-v1',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('preview')
   req.onerror=req.onblocked=()=>no(Error('Storage unavailable'))
   req.onsuccess=()=>{
    const db=req.result
    const read=db.transaction('preview').objectStore('preview').get(tag)
    read.onsuccess=()=>ok(read.result);read.onerror=()=>no(read.error);db.close()
   }
  })
  if(!r)return null
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:new TextEncoder().encode(tag)},r.key,r.bytes)
  const state=JSON.parse(new TextDecoder().decode(plain))
  if(state.until<=Date.now()||state.saved>Date.now()+60000){run({op:'erase',tag}).catch(()=>{});return null}
  return state
 }
 function start(){
  if(AppLock.locked()||location.hash||location.search.includes('calls=1'))return
  try{
   tag=document.querySelector('meta[name="vynk-cache"]')?.content||''
   if(navigator.userAgent.includes('VynkCache/1'))tag=prompt('ConnectChat.cacheTag','')||''
   if(!tag)return
   document.documentElement.classList.add('v-boot')
   // Defer optional worker startup on both Android and the web.
   const initialTag=tag
   setTimeout(()=>{
    if(initialTag===tag&&!worker&&!document.hidden&&!call&&!AppLock.locked())run({op:'ready'}).catch(()=>{})
   },850)
   setTimeout(()=>document.documentElement.classList.remove('v-boot'),750)
   readPreview(tag).then(data=>{
    if(data&&preparing&&!user&&!AppLock.locked()&&!document.hidden&&data.device===localStorage.getItem('cc-device')&&Date.now()<data.until)preview(data)
   }).catch(()=>{}).finally(()=>document.documentElement.classList.remove('v-boot'))
  }catch{}
 }
 function finish(s){
  const cid=owner===s.user.id?selected:null
  close();clearTimeout(expiryTimer);selected=null
  if(tag!==s.launchTag||owner&&owner!==s.user.id)erase()
  tag=s.launchTag;owner=s.user.id
  return cid
 }
 const safeText=m=>m&&!m.deleted&&!m.onceKind&&!m.expires&&!m.live&&!m.poll&&m.kind==='text'&&m.body&&!/^CC[23]:|^vynk:|^📍|^\[Encrypted/.test(m.body)
 function schedule(){
  clearTimeout(saveTimer)
  if(!tag||!owner)return
  saveTimer=setTimeout(()=>{
   if(!tag||!user||user.id!==owner||!ccIdentity||AppLock.locked())return
   const saved=Date.now(),until=Math.min(saved+6*3600000,sessionEnd)
   if(until<=saved)return
   const data={saved,until,owner,device:ccIdentity.device,name:user.name,photo:user.photo,summary,rooms:[...rooms],avatars:[...avatars]}
   run({op:'save',tag,data}).catch(()=>{})
  },90)
 }
 let sessionEnd=0
 function remember(s,cid,changed){
  if(!s.launchTag||!ccIdentity||AppLock.locked())return
  if(!tag||tag!==s.launchTag||owner!==s.user.id)finish(s)
  sessionEnd=Date.now()+Math.max(0,s.sessionEnds-s.serverTime-30000)
  if(!Number.isFinite(sessionEnd))return
  let dirty=false
  if(changed||!summary.length){
   // Invalidate cached rows on new last-message identities or edits, including deletes.
   const priorByChat=new Map(summary.map(item=>[item.id,item]))
   for(const c of s.chats){
    const prior=priorByChat.get(c.id)
    if(prior&&prior.last!==(c.last?.id||0)+':'+(c.last?.deleted||0)+':'+(c.last?.edited||0)){
     rooms.delete(c.id);revision=''
    }
   }
   summary=s.chats.filter(c=>!c.archived).slice(0,40).map(c=>({
    id:c.id,last:(c.last?.id||0)+':'+(c.last?.deleted||0)+':'+(c.last?.edited||0),title:c.title,photo:chatPhoto(c),unread:c.unread,created:c.last?.created,
    text:safeText(c.last)?c.last.body.slice(0,160):c.last?'Message':'Start a conversation'
   }))
   const ids=new Set(summary.map(c=>c.id))
   const photos=new Set([s.user.photo,...summary.map(c=>c.photo)])
   for(const id of rooms.keys())if(!ids.has(id))rooms.delete(id)
   for(const k of avatars.keys())if(!photos.has(k))avatars.delete(k)
   dirty=true
  }
  if(cid&&s.messages&&summary.some(c=>c.id===cid)){
   const rows=s.messages.slice(-18).filter(safeText).map(m=>({text:m.body.slice(0,1800),created:m.created,mine:m.sender===owner,sender:m.sender===owner?'':m.senderName}))
   const stamp=cid+JSON.stringify(rows)
   if(stamp!==revision){
    revision=stamp;rooms.delete(cid);rooms.set(cid,rows)
    if(rooms.size>12)rooms.delete(rooms.keys().next().value)
    dirty=true
   }
  }
  if(dirty)schedule()
 }
 function photo(key,blob){
  if(!tag||!owner||!key||blob.type!=='image/jpeg'||avatars.has(key)||avatars.size>=16||blob.size>160000)return
  const reader=new FileReader(),current=tag
  reader.onload=()=>{if(current===tag&&avatars.size<16){avatars.set(key,reader.result);schedule()}}
  reader.readAsDataURL(blob)
 }
 window.addEventListener('storage',e=>{if(e.key==='vynk-logout'||e.key==='vynk-account-change'){clear();location.reload()}})
 function logout(){clear();try{localStorage.setItem('vynk-logout',crypto.randomUUID())}catch{}}
 start()
 return {clear,finish,remember,photo,bubbles,logout,
  state:path=>worker&&!dead&&user&&!call?run({op:'state',path},12500):null,
  open:(body,identity,cid)=>worker&&!dead?run({op:'open',body,identity,cid}).catch(()=>CCrypto.open(body,identity,cid)):CCrypto.open(body,identity,cid)}
})()

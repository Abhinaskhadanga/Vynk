'use strict'
// Restored content belongs to the signed-in account and is never posted to the chat API.
const Timeline=(()=>{
 const enc=new TextEncoder(),dec=new TextDecoder()
 let loaded=null,revision=0,urls=new Map()
 const mediaType=type=>/^(image\/(jpeg|gif|webp|png)|audio\/(ogg|mpeg|mp4|wav|webm)|video\/(mp4|webm))$/.test(String(type).split(';')[0])
 const storageKey=(uid,cid)=>['timeline',uid,cid]
 async function encrypt(key,bytes){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  return new Blob([iv,await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)])
 }
 async function decrypt(key,blob){
  const iv=new Uint8Array(await blob.slice(0,12).arrayBuffer())
  return crypto.subtle.decrypt({name:'AES-GCM',iv},key,await blob.slice(12).arrayBuffer())
 }
 async function read(db,uid,cid,info){
  const data=await new Promise((ok,no)=>{
   const req=db.transaction('styles').objectStore('styles').get(storageKey(uid,cid))
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  })
  if(!data)return []
  if(info)info.revision=data.revision
  const records=JSON.parse(dec.decode(await decrypt(data.key,data.messages)))
  for(const [i,record] of records.entries()){
   const blob=data.files[i]
   if(blob)record.media={key:data.key,blob}
  }
  return records
 }
 async function mediaBytes(item){
  if(item.media instanceof Blob)return item.media.arrayBuffer()
  return decrypt(item.media.key,item.media.blob)
 }
 const token=m=>m.id?'id:'+m.id:'legacy:'+JSON.stringify([m.time,m.mine,m.text,m.file])
 // 3.8 backups lack message IDs. Match each older record at most once.
 function combine(previous,rows){
  const unique=new Map()
  for(const m of [...previous,...rows]){
   const k=token(m),old=unique.get(k)
   unique.set(k,{...m,media:m.media||old?.media,type:m.type||old?.type})
  }
  const all=[...unique.values()]
  const tagged=new Set(all.filter(m=>m.id).map(m=>m.time+':'+m.mine))
  return all.filter(m=>m.id||!tagged.has(m.time+':'+m.mine)).sort((a,b)=>a.time-b.time||(a.id||0)-(b.id||0))
 }
 async function prepare(db,uid,room,current){
  const prior=await read(db,uid,room.id)
  const rows=combine(prior,room.messages)
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const files=[],metadata=[]
  for(const row of rows){
   current()
   const {media,...plain}=row
   metadata.push(plain)
   files.push(media?await encrypt(key,await mediaBytes(row)):null)
  }
  return {revision:crypto.randomUUID(),key,files,messages:await encrypt(key,enc.encode(JSON.stringify(metadata)))}
 }
 const waiting=new Map(),loading=new Map()
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue
   const node=entry.target,load=waiting.get(node)
   observer.unobserve(node)
   waiting.delete(node)
   if(node.isConnected&&load)load()
  }
 },{root:document.getElementById('messages'),rootMargin:'700px 0px'}):null
 function release(detachedOnly=false){
  for(const [node,controller] of loading){
   if(detachedOnly&&node.isConnected||node.closest('.voice-dock'))continue
   controller.abort();loading.delete(node)
  }
  for(const node of waiting.keys()){
   if(detachedOnly&&node.isConnected)continue
   observer.unobserve(node)
   waiting.delete(node)
  }
  for(const [node,url] of urls){
   if(detachedOnly&&node.isConnected)continue
   if(node.isConnected&&node.closest(".voice-dock"))continue
   URL.revokeObjectURL(url)
   urls.delete(node)
  }
 }
 function clear(){revision++;loaded=null;release()}
 async function load(cid){
  clear()
  const gen=revision,uid=user?.id
  if(!uid||!cid)return
  let db
  try{
   db=await Backup.dbOpen()
   const rows=await read(db,uid,cid)
   if(gen!==revision||active!==cid||user?.id!==uid)return
   loaded={uid,cid,rows}
   if(rows.length&&chat())renderChat(true)
  }catch{if(gen===revision)toast('Could not load local chat history.')}
  finally{db?.close()}
 }
 const unavailable=m=>m.encrypted&&['[Encrypted message unavailable on this device]','[Encrypted message]'].includes(m.body)
 function merge(live,rows,uid,cid,cutoff=0){
  const map=new Map(live.map(m=>[m.id,m])),legacy=new Map()
  for(const m of live){
   const key=m.created+':'+(m.sender===uid)
   if(!legacy.has(key))legacy.set(key,[])
   legacy.get(key).push(m)
  }
  const extra=[]
  for(const [i,item] of rows.entries()){
   if(item.time<cutoff)continue
   const matches=legacy.get(item.time+':'+item.mine)||[]
   const match=item.id?map.get(item.id):matches.find(m=>m.deleted||m.expires||unavailable(m)||(m.body===item.text&&(m.name||'')===item.file))||matches.find(m=>m.edited)
   if(match){
    if(match.deleted||match.expires)continue
    if(unavailable(match)){match.body=item.text;match.recovered=true
     if(item.media&&mediaType(item.type)){
      match.kind=item.type.split('/')[0];match.mime=item.type;match.name=item.file
     }}
    if(item.media&&mediaType(item.type)&&match.kind!=='text')match.fallback=item
    continue
   }
   const kind=item.media&&mediaType(item.type)?item.type.split('/')[0]:'text'
   extra.push({id:'local-'+i,cid,created:item.time,sender:item.mine?uid:null,senderName:item.from,kind,
    body:item.text||(!item.media?item.file:''),name:item.file,reactions:[],local:true,fallback:item,sourceId:item.id})
  }
  return live.concat(extra).sort((a,b)=>a.created-b.created||(a.sourceId||Number(a.id)||0)-(b.sourceId||Number(b.id)||0))
 }
 function visible(live,hasOlder){
  if(!loaded||loaded.cid!==active||loaded.uid!==user?.id)return live
  return merge(live.map(m=>({...m})),loaded.rows,user.id,active,hasOlder?live[0]?.created:0)
 }
 async function showMedia(node,m){
  const gen=revision
  try{
   const raw=await mediaBytes(m.fallback)
   if(!node.isConnected||gen!==revision)return
   const blob=new Blob([raw],{type:m.fallback.type.split(';')[0]})
   node.drawWave?.(blob)
   const url=URL.createObjectURL(blob)
   urls.set(node,url);node.src=url
  }catch{if(node.isConnected)node.replaceWith(el('span','','Saved media unavailable'))}
 }
 function bind(node,m,url,defer=true){
  if(node.tagName==='IMG')node.decoding='async'
  if(!observer||!defer)return loadMedia(node,m,url)
  waiting.set(node,()=>loadMedia(node,m,url))
  observer.observe(node)
 }
 function loadMedia(node,m,url){
  if(m.local||(m.recovered&&m.fallback)){queueMicrotask(()=>showMedia(node,m));return}
  if(m.fileKey){
   const g=generation,controller=new AbortController()
   loading.set(node,controller)
   const valid=()=>g===generation&&node.isConnected&&!controller.signal.aborted
   const label=node.alt||'Photo'
   const progress=node.tagName==='IMG'?n=>{node.alt=n===100?label:'Downloading '+n+'%'}:undefined
   sealedBlob(m,progress,controller.signal).then(blob=>{
    if(!valid())return
    node.drawWave?.(blob)
    const src=URL.createObjectURL(blob);urls.set(node,src);node.src=src
   }).catch(()=>{
    if(!valid())return
    if(m.fallback){showMedia(node,m);return}
    const retry=btn('Retry download',()=>{
     if(g!==generation||AppLock.locked())return
     retry.replaceWith(node);loadMedia(node,m,url)
    })
    node.replaceWith(retry)
   }).finally(()=>{if(loading.get(node)===controller)loading.delete(node)})
   return
  }
  if(m.fallback)node.addEventListener('error',()=>showMedia(node,m),{once:true})
  node.src=url
  if(node.drawWave)fetch(url).then(r=>r.ok?r.blob():null).then(b=>{if(b&&node.isConnected)node.drawWave(b)}).catch(()=>{})
 }
 function localMenu(m){
  const d=openDialog('Restored on this device')
  if(m.body){
   d.append(btn('Copy text',async()=>{await navigator.clipboard.writeText(m.body);closeDialog();toast('Copied')}))
   d.append(btn('Quote in a new message',()=>{
    const input=$('message'),text='> '+m.body.replaceAll('\n','\n> ')+'\n'+input.value
    if(text.length>input.maxLength)throw Error('The quote is too long. Copy part of the text instead.')
    closeDialog();input.value=text;input.focus()
   }))
  }
  d.append(el('p','','This saved copy is visible only to you. New messages go to the original chat.'))
 }
 return {storageKey,prepare,load,clear,release,visible,merge,bind,localMenu,read,mediaBytes,mediaType,unavailable}
})()

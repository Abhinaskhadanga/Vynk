'use strict'
// A portable archive belongs to one account and origin. The server never receives the file or passphrase.
const Backup=(()=>{
 const enc=new TextEncoder(),dec=new TextDecoder(),block=1024*1024
 const routes=['auto','compat','direct','relay']
 let pending
 function valid(ok,message='Invalid backup file.'){if(!ok)throw Error(message)}
 async function derive(pass,salt){
  const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 // V2 is a sequence of authenticated records. Bind the record index and header
 // to every record and require an authenticated end marker.
 function params(header,i){
  valid(Number.isSafeInteger(i)&&i>=0&&i<4294967296)
  const iv=header.slice(24)
  new DataView(iv.buffer).setUint32(8,i)
  return {name:'AES-GCM',iv,additionalData:header}
 }
 async function pack(data,pass,current){
  const header=crypto.getRandomValues(new Uint8Array(36));header.set(enc.encode('CCBACK02'))
  const key=await derive(pass,header.slice(8,24)),out=[header]
  let index=0
  async function write(bytes){
   current()
   const sealed=await crypto.subtle.encrypt(params(header,index++),key,bytes)
   const length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,sealed.byteLength)
   out.push(length,new Blob([sealed]))
  }
  const json=x=>write(enc.encode(JSON.stringify(x)))
  const {rooms,...info}=data
  await json({...info,format:2})
  for(const room of rooms){
   const {messages,...meta}=room
   await json({room:meta})
   for(let i=0;i<messages.length;i+=100){
    const page=messages.slice(i,i+100)
    await json({rows:page.map(({media,...m})=>({...m,bytes:media?.size||0}))})
    for(const msg of page)if(msg.media){
     for(let pos=0;pos<msg.media.size;pos+=block)await write(await msg.media.slice(pos,pos+block).arrayBuffer())
    }
   }
  }
  await json({end:true})
  return new Blob(out,{type:'application/octet-stream'})
 }
 async function unpack(blob,pass,owner,current,compare=false){
  valid(blob&&blob.size>52,'Choose a Vynk .ccb backup.')
  const header=new Uint8Array(await blob.slice(0,36).arrayBuffer())
  const format=dec.decode(header.slice(0,8))
  valid(['CCBACK01','CCBACK02'].includes(format),'This is not a Vynk backup.')
  const key=await derive(pass,header.slice(8,24))
  const damaged='Incorrect backup password or damaged file. Nothing was changed.'
  let index=0,pos=36
  async function read(){
   current()
   const old=format==='CCBACK01'
   let length=blob.size-36
   if(!old){
    valid(pos+4<=blob.size,damaged)
    length=new DataView(await blob.slice(pos,pos+4).arrayBuffer()).getUint32(0);pos+=4
    valid(length>=16&&pos+length<=blob.size,damaged)
   }
   const bytes=await blob.slice(pos,pos+length).arrayBuffer();pos+=length
   try{return await crypto.subtle.decrypt(old?{name:'AES-GCM',iv:header.slice(24),additionalData:header}:params(header,index++),key,bytes)}
   catch{throw Error(damaged)}
  }
  const json=async()=>JSON.parse(dec.decode(await read()))
  const data=await json()
  valid(data.owner===owner&&data.origin===location.origin,'This backup belongs to another account or site.')
  valid(Number.isFinite(data.time)&&appearanceThemes.some(t=>t[0]===data.theme)&&routes.includes(data.route))
  if(format==='CCBACK02'){
   valid(data.format===2);data.rooms=[]
   let room
   while(true){
    const record=await json()
    if(record.end===true){valid(pos===blob.size,damaged);break}
    if(record.room){room={...record.room,messages:[]};data.rooms.push(room);continue}
    valid(room&&Array.isArray(record.rows))
    for(const row of record.rows){
     const {bytes,media,...m}=row
     valid(Number.isSafeInteger(bytes)&&bytes>=0&&!media)
     if(bytes){
      const chunks=[]
      for(let left=bytes;left>0;left-=block){
       const piece=await read()
       valid(piece.byteLength===Math.min(left,block),damaged)
       if(!compare)chunks.push(new Blob([piece]))
      }
      if(!compare)m.media=new Blob(chunks)
     }
     room.messages.push(m)
    }
   }
  }else valid(data.format===1&&Array.isArray(data.rooms))
  const check=style=>{
   valid(style&&typeof style==='object')
   const clean=cleanChatStyle(style)
   valid(clean.wall===style.wall&&clean.sent===style.sent&&clean.received===style.received&&clean.dim===style.dim)
   return clean
  }
  data.base=check(data.base)
  const seen=new Set()
  for(const room of data.rooms){
   valid(typeof room.id==='string'&&!seen.has(room.id)&&typeof room.title==='string'&&Array.isArray(room.messages))
   seen.add(room.id)
   if(room.style)room.style=check(room.style)
   for(const m of room.messages){
    valid(typeof m.text==='string'&&typeof m.from==='string'&&Number.isFinite(m.time)&&typeof m.mine==='boolean'&&typeof m.file==='string')
    valid(m.id==null||Number.isSafeInteger(m.id)&&m.id>0)
    if(m.media){
     valid(typeof m.type==='string'&&Timeline.mediaType(m.type))
     if(data.format===1)m.media=new Blob([Uint8Array.from(atob(m.media),v=>v.charCodeAt(0))])
    }
   }
  }
  return data
 }
 function toBase64(bytes){
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
 }
 async function collect(owner,history,media,progress,current){
  const rooms=chats.map(c=>({id:c.id,title:c.title,encrypted:encrypted(c.id),messages:[]}))
  const data={format:2,origin:location.origin,owner,time:Date.now(),base:readChatStyle(),theme:appearance[0],route:localStorage.getItem('cc-route')||'auto',history,rooms,skipped:0,missing:0}
  const db=await dbOpen()
  try{
   for(const [i,room] of rooms.entries()){
    current()
    progress.textContent='Preparing chat '+(i+1)+' of '+rooms.length
    const style=await individualStyle(owner,room.id)
    if(style)room.style=cleanChatStyle(style)
    if(!history)continue
    let before=Number.MAX_SAFE_INTEGER
    const pages=[]
    while(true){
     current()
     const page=await api('history?chat='+encodeURIComponent(room.id)+'&before='+before)
     if(!page.length)break
     valid(page[0].id<before,'Could not finish chat history. Retry the backup.')
     before=page[0].id;pages.push(page)
     if(page.length<100)break
    }
    const local=await Timeline.read(db,owner,room.id)
    for(const m of Timeline.merge(pages.reverse().flat(),local,owner,room.id)){
     current()
     if(m.deleted||m.expires||m.onceKind)continue
     if(Timeline.unavailable(m)){data.skipped++;continue}
     const msg={id:m.local?m.sourceId:m.id,from:m.senderName||'',text:m.body||'',time:Number(m.created),file:m.name||'',mine:m.sender===owner}
     if(m.name&&media&&['image','audio','video'].includes(m.kind)){
      const res=m.local||(m.recovered&&m.fallback)?null:await fetch(apiPath('attachment/'+m.id))
      if(res?.ok){msg.media=m.fileKey?await CCrypto.unpack(await res.arrayBuffer(),m.fileKey,m.cid,m.mime):await res.blob();msg.type=m.mime}
      else if(m.fallback?.media){msg.media=new Blob([await Timeline.mediaBytes(m.fallback)]);msg.type=m.fallback.type}
      else if(res?.status===404)data.missing++
      else throw Error('Could not fetch media. Retry the backup.')
     }else if(m.name)data.missing++
     room.messages.push(msg)
    }
   }
  }finally{db.close()}
  return data
 }
 function summary(data){
  const total=data.rooms.reduce((sum,r)=>sum+r.messages.length,0)
  return new Date(data.time).toLocaleString()+' · '+data.rooms.length+' chats · '+total+' saved messages · '+data.rooms.filter(r=>r.style).length+' individual styles.'+(data.skipped?' '+data.skipped+' unreadable messages excluded.':'')+(data.missing?' '+data.missing+' attachment files excluded.':'')
 }
 async function writeFile(blob,filename,transfer=false){
  const name=filename||'Vynk-'+new Date().toISOString().slice(0,10)+'.ccb'
  if(!navigator.userAgent.includes('ConnectChatAndroid/')){
   const link=el('a');link.href=URL.createObjectURL(blob);link.download=name;link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   return 'Download requested. Check your downloads for the .ccb file.'
  }
  valid(!pending,'A save is already in progress.')
  const token=crypto.randomUUID()
  return new Promise((resolve,reject)=>{
   pending={blob,token,resolve,reject,transfer}
   if(prompt('ConnectChat.'+(filename?'file':'save')+'.'+token+'.'+blob.size,filename||(transfer?'transfer':''))!=='ready')finish(token,false)
  })
 }
 function finish(token,ok){
  if(!pending||pending.token!==token)return
  const task=pending;pending=null
  if(ok)task.resolve(task.transfer?token:'Backup saved.')
  else task.reject(Error('Save cancelled or failed.'))
 }
 async function part(token,offset){
  if(!pending||token!==pending.token)return
  const bytes=new Uint8Array(await pending.blob.slice(offset,offset+49152).arrayBuffer())
  if(pending?.token===token)prompt('ConnectChat.chunk.'+token+'.'+offset,toBase64(bytes))
 }
 function dbOpen(){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('connectchat-appearance',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('styles')
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)
  })
 }
 const archiveKey=id=>['archive',id,1]
 async function saved(id){
  const db=await dbOpen()
  try{return await new Promise((resolve,reject)=>{
   const req=db.transaction('styles').objectStore('styles').get(archiveKey(id))
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  })}finally{db.close()}
 }
 async function restore(data,current){
  const db=await dbOpen()
  const old=new Map(),ids=new Set(chats.map(c=>c.id))
  function put(key,value){old.set(key,localStorage.getItem(key));localStorage.setItem(key,value)}
  try{
   const prepared=new Map()
   if(data.history)for(const room of data.rooms){
    if(ids.has(room.id)&&room.messages.length)prepared.set(room.id,await Timeline.prepare(db,data.owner,room,current))
   }
   current()
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('styles','readwrite'),store=tx.objectStore('styles')
    tx.oncomplete=resolve;tx.onabort=()=>reject(Error('Storage unavailable. Restore cancelled.'))
    try{
     for(const [cid,snapshot] of prepared)store.put(snapshot,Timeline.storageKey(data.owner,cid))
     put('cc-theme',data.theme);put('cc-route',data.route);put(styleKey(),JSON.stringify(data.base))
     for(const r of data.rooms){
      if(!ids.has(r.id))continue
      if(r.style)store.put(r.style,[data.owner,r.id])
      if(r.encrypted===true)put('cc-encrypt:'+data.owner+':'+r.id,'yes')
     }
    }catch(e){tx.abort();reject(e)}
   })
  }catch(e){
   for(const [k,v] of old)if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)
   throw e
  }finally{db.close()}
  current();applyAppearance(data.theme);await restoreChatStyle();await Timeline.load(active);renderList()
 }
 function complete(data){
  const d=openDialog('Restore complete')
  const matches=data.rooms.filter(r=>r.messages.length&&chats.some(c=>c.id===r.id))
  const skipped=data.rooms.filter(r=>r.messages.length).length-matches.length
  d.append(el('p','',matches.length+' chats matched. Restored history is on this device. Live copies take priority.'+(skipped?' '+skipped+' unavailable chats skipped.':'')))
  for(const r of matches){
   const chatInfo=chats.find(c=>c.id===r.id)
   d.append(btn('Open '+chatInfo.title,async()=>{closeDialog();setTab('chats');await openChat(r.id)}))
  }
  d.append(btn('Go to chats',()=>{closeDialog();setTab('chats')},'primary'))
 }
 // Only compare records included in the older snapshot. New incoming messages are expected.
 function compareSaved(before,now){
  const byId=new Map(now.rooms.map(r=>[r.id,r]))
  const checks=[]
  function add(label,matched,total){checks.push({label,matched,total})}
  let rooms=0,styles=0,custom=0,messages=0,matched=0,preferences=0
  const style=x=>JSON.stringify(x?cleanChatStyle(x):null)
  const fingerprint=m=>JSON.stringify([m.id||null,m.mine,m.time,m.text,m.file])
  for(const old of before.rooms){
   const room=byId.get(old.id)
   if(old.style||room?.style)custom++
   messages+=old.messages.length
   if(!room)continue
   rooms++
   if(old.style&&style(old.style)===style(room.style))styles++
   if(old.encrypted===room.encrypted)preferences++
   const seen=new Map()
   for(const row of room.messages){
    const k=fingerprint(row)
    seen.set(k,(seen.get(k)||0)+1)
   }
   for(const row of old.messages){
    const k=fingerprint(row),n=seen.get(k)||0
    if(n){matched++;seen.set(k,n-1)}
   }
  }
  add('Chats',rooms,before.rooms.length)
  add('Message records',matched,messages)
  add('Individual chat styles',styles,custom)
  add('Default wallpaper and colours',Number(style(before.base)===style(now.base)),1)
  add('Theme',Number(before.theme===now.theme),1)
  add('Call route preference',Number(before.route===now.route),1)
  if(before.rooms.every(r=>typeof r.encrypted==='boolean'))add('Chat encryption preferences',preferences,before.rooms.length)
  return checks
 }
 async function compareFile(data,status,current){
  const now=await collect(data.owner,data.history,false,status,current)
  current()
  const checks=compareSaved(data,now)
  const panel=el('section','geo-panel')
  const mismatch=checks.some(t=>t.total!==t.matched)
  panel.append(el('strong','',mismatch?'Differences found':'Checked items match'))
  for(const {label,matched,total} of checks){
   const row=el('div','backup-check')
   row.append(el('span','',label),el('strong','',total?matched+' / '+total:'Not tested'))
   panel.append(row)
  }
  if(!data.history||!checks[1].total)panel.append(el('p','','This backup has no message records to compare.'))
  if(data.skipped||now.skipped)panel.append(el('p','','Unreadable messages excluded from the backup or current history.'))
  panel.append(el('small','','Compares saved chat records, text, attachment names and listed preferences. Does not compare attachment contents, permissions, app lock, disappearing messages or new chats.'),
   el('p','',mismatch?'Keep your backup. Edits, deletions and changed settings can also cause differences. Nothing was restored.':'Nothing was restored or changed. Keep your backup.'),
   btn('Done',closeDialog,'primary'))
  status.replaceWith(panel)
 }
 function form(mode){
  const owner=user.id,transfer=mode==='transfer',create=transfer||mode==='create',read=mode==='read',compare=mode==='compare'
  const d=openDialog(transfer?'Prepare transfer file':compare?'Compare with backup':create?'Create backup':read?'Import 3.8 archive':'Restore backup')
  const pick=el('input'),pass=el('input'),repeat=el('input'),status=el('p','backup-status')
  const current=()=>valid(user?.id===owner&&status.isConnected&&$('dialog').open,'Session changed. Please retry.')
  pick.type='file';pick.accept='.ccb,application/octet-stream'
  for(const field of [pass,repeat]){field.type='password';field.maxLength=256;field.autocomplete='new-password'}
  pass.placeholder='Backup password';repeat.placeholder='Repeat backup password'
  status.setAttribute('role','status')
  function option(label){
   const box=el('input'),row=el('label','choice')
   box.type='checkbox';box.checked=true;row.append(box,el('span','',label));d.append(row);return box
  }
  if(create)d.append(el('p','','Choose a separate password of 12 or more characters. Keep it safe. Lost backup passwords cannot be recovered.'))
  else if(!read)d.append(el('p','','Select a .ccb file made by Stable 3.8 or later for this account.'),pick)
  if(compare)d.append(el('p','','Use your pre-update backup from this phone. Vynk fetches current chat history and compares it here. The file and password stay on this device.'))
  d.append(pass)
  if(create)d.append(repeat)
  const history=create&&option('Include readable chat history')
  const media=create&&option('Include photos, audio and video')
  if(create){
   history.onchange=()=>{media.disabled=!history.checked}
   d.append(el('p','','Large files need enough device storage. Readable encrypted texts are included in the password-protected archive. Excludes disappearing or deleted messages, unavailable encrypted texts, document contents, private keys, passwords and Android permissions.'))
  }
  const submit=btn(compare?'Compare without restoring':create?'Create encrypted file':read?'Review archive':'Review backup',async()=>{
   status.textContent='';submit.disabled=true
   try{
    const password=pass.value
    valid(password.length>=12,'Use at least 12 characters.')
    if(create){
     valid(password===repeat.value,'Passwords do not match.')
     const data=await collect(owner,history.checked,media.checked,status,current)
     current();status.textContent='Encrypting…'
     const blob=await pack(data,password,current)
     current();pass.value=repeat.value=''
     const result=await writeFile(blob,undefined,transfer)
     if(!transfer)status.textContent=result+' '+summary(data)
     else{
      current()
      const native=navigator.userAgent.includes('ConnectChatAndroid/')
      status.textContent='Check the saved file before removing the original app. '+summary(data)
      const file=new File([blob],'Vynk-transfer.ccb',{type:'application/octet-stream'})
      const share={files:[file]}
      d.querySelector('.share-transfer')?.remove()
      if(native||navigator.canShare?.(share))d.append(btn('Share encrypted file',async()=>{
       current()
       if(native){
        if(prompt('ConnectChat.shareTransfer',result)!=='ok')throw Error('Share the saved .ccb from Files.')
       }else await navigator.share(share)
      },'primary share-transfer'))
      else status.textContent+=' Move the .ccb file from Downloads using USB or nearby sharing.'
     }
    }else{
     let file=read?await saved(owner):pick.files[0]
     valid(file,read?'No saved 3.8 archive on this device. Choose Restore from file instead.':'Choose a backup file.')
     status.textContent='Checking backup…'
     const data=await unpack(file,password,owner,current,compare);current();pass.value=''
     if(compare){
      await compareFile(data,status,current)
      pick.remove();pass.remove();submit.remove()
      return
     }

     const review=el('div','backup-review')
     status.textContent=summary(data)
     const apply=btn('Restore now',async()=>{
      apply.disabled=true
      try{
       await restore(data,current);current()
       if(data.history)complete(data)
       else{closeDialog();toast('Settings restored')}
      }catch(e){status.textContent=e.message;apply.disabled=false}
     },'primary')
     review.append(el('p','','This replaces the current theme, matching custom styles and call route.'+(data.history?' Saved messages will appear in matching original chats on this device.':'')+' Live messages are never resent or deleted.'),apply)
     d.replaceChildren(d.firstChild,status,review)
    }
   }catch(e){status.textContent=e.message}
   finally{submit.disabled=false}
  },'primary backup-submit')
  d.append(submit,status)
 }
 function menu(){
  const d=openDialog('Backup & restore')
  d.append(el('p','','Signed in as @'+user.handle+' · '+chats.length+' live chats. Your account reconnects to messages stored on the server.'),
   btn('Moving from 3.6',()=>{
    const m=openDialog('Moving from 3.6')
    m.append(el('p','','Keep 3.6 installed. Sign in to Stable with the same username. Check Chats and Archived for your conversations.'),
     el('p','','3.6 cannot export its private storage. Select your original wallpaper photos again. To match bubble colours, pick a screenshot in the style editor and tap each bubble.'),
     el('p','','Old device keys and unreadable messages stay in 3.6. Turn on Android call alerts separately.'),
     btn('Theme & wallpaper',chooseAppearance),btn('Individual chats',selectStyleChat),btn('Create a Stable backup',()=>form('create')))
   }),btn('Create backup',()=>form('create')),btn('Compare with backup',()=>form('compare')),btn('Restore from file',()=>form('restore')),btn('Import 3.8 archive',()=>form('read')),
   el('p','','Backups are encrypted with your own password. They include theme, wallpapers, bubble colours, call route and enabled encryption preferences. Restored messages appear in their original chats on this device. Use Import 3.8 archive for a previously saved copy.'))
 }
 return {menu,part,finish,dbOpen,writeFile,transfer:form,compare:()=>form('compare')}
})()
function backupDialog(){Backup.menu()}

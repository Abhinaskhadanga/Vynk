'use strict'
// Render message text as text nodes. Only canonical web addresses become links.
const ChatLinks=(()=>{
 const common=/\.(?:com|org|net|edu|gov|mil|int|biz|info|name|mobi|travel|online|site|app|dev|tech|store|cloud|xyz|live|world|blog|shop|space|news|social|digital|media|design|link|chat|pro|museum|io|in|ai|co|uk|us|me|tv|gg|ly|to|be|au|ca|nz|fr|de|se|fi|ch|it|es|nl|za|id|jp|cn|kr|sg|br|ru|ua|pk|lk|np|bd|ae|sa|mx|ar|ph|ng|pt|pl|at|eu|gl|cc|fm|is|sh|so|my|vn|tw|hk|xn--[a-z0-9-]+)$/i
 const candidate=/(?:https?:\/\/[^\s<>"“”‘’\x60\\]+|(?:www\.)?(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}]{2,24}(?::[0-9]{1,5})?(?:[/?#][^\s<>"“”‘’\x60\\]*)?)/giu
 const unsafe=/[\x00-\x20\\\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u
 function href(raw){
  if(!raw||raw.length>4096||unsafe.test(raw))return null
  const explicit=/^https?:\/\//i.test(raw)
  if(!explicit&&!/^[^:/?#]+\.[^:/?#]+(?::\d+)?(?:[/?#]|$)/u.test(raw))return null
  const address=explicit?raw:'https://'+raw
  if(!/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(address))return null
  try{
   const u=new URL(address)
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.hostname||u.href.length>4096)return null
   if(!explicit&&!/^www\./i.test(raw)&&!common.test(u.hostname))return null
   if(!u.hostname.startsWith('[')&&u.hostname.split('.').some(part=>!part||part.startsWith('-')||part.endsWith('-')))return null
   return u.href
  }catch{return null}
 }
 function parts(text){
  const out=[]
  let last=0
  const scan=new RegExp(candidate)
  let match
  while((match=scan.exec(text))){
   const i=match.index
   if(i&&/[\p{L}\p{N}_.@/\\-]$/u.test(text.slice(Math.max(0,i-2),i)))continue
   // Avoid linking just the host inside an e-mail, an unsafe scheme or a login URL.
   const prefix=text.slice(Math.max(0,i-512),i).split(/[\s<>]/).pop()
   if(/(?:^|[("'=])(?:javascript|data|vbscript|file|intent|mailto|blob|ftp|tel):/i.test(prefix))continue
   let raw=match[0]
   if(/^[@\\\p{L}\p{N}_-]/u.test(text.slice(i+raw.length)))continue
   const stop=raw.search(/[\p{Extended_Pictographic}\p{Regional_Indicator}。，、！？；：…]|[,;](?=https?:\/\/|www\.)/iu)
   if(stop!==-1){raw=raw.slice(0,stop);scan.lastIndex=i+Math.max(1,stop)}
   const balance={')':0,']':0,'}':0}
   for(const ch of raw){
    const pair={'(':')','[':']','{':'}'}[ch]
    if(pair)balance[pair]++
    else if(ch in balance)balance[ch]--
   }
   let end=raw.length
   while(end){
    const ch=raw[end-1]
    if(/[.,!?:;'*~]/.test(ch)){end--;continue}
    if(balance[ch]<0){balance[ch]++;end--;continue}
    break
   }
   raw=raw.slice(0,end)
   const url=href(raw)
   if(!url)continue
   if(i>last)out.push({text:text.slice(last,i)})
   out.push({text:raw,url});last=i+end
  }
  if(last<text.length)out.push({text:text.slice(last)})
  return out
 }
 function open(e,url){
  if(e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  const fail=()=>{
   const message='Could not open link. Allow pop-ups or choose a default browser and try again.'
   const parent=e.currentTarget.closest('dialog')
   if(!parent){toast(message);return}
   const status=parent.querySelector('.link-error')||el('span','link-error')
   status.setAttribute('role','alert');status.textContent=message
   e.currentTarget.after(status)
  }
  if(!e.isTrusted||href(url)!==url)return fail()
  let tab
  try{
   if(navigator.userAgent.includes('VynkLinks/1')){
    if(prompt('ConnectChat.link',url)!=='ok')fail()
    return
   }
   // Open synchronously to detect blocked tabs. Sever the opener before navigating.
   tab=window.open('about:blank','_blank')
   if(!tab)return fail()
   tab.opener=null
   const link=tab.document.createElement('a')
   link.rel='noreferrer noopener';link.referrerPolicy='no-referrer';link.href=url
   tab.document.body.append(link);link.click()
  }catch{try{tab?.close()}catch{}fail()}
 }
 function render(value){
  const node=el('div','body')
  for(const part of parts(String(value))){
   if(!part.url){node.append(document.createTextNode(part.text));continue}
   const a=el('a','chat-url',part.text)
   a.href=part.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer'
   a.addEventListener('click',e=>open(e,part.url))
   node.append(a)
  }
  return node
 }
 return {render,parts,href}
})()

// Regular chat photos and private one-view photos share preparation, never thumbnails.
const ChatPhotos=(()=>{
 const limit=10*1024*1024
 const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.max(1,Math.round(n/1024))+' KB'
 const supported=file=>/^image\/(jpeg|png|webp|gif)$/i.test(file.type)
 const key=()=> 'vynk-photo-quality:'+user.id
 function preferred(){try{return localStorage.getItem(key())==='hd'?'hd':'standard'}catch{return 'standard'}}
 function settings(){
  const d=openDialog('Data/Media'),status=el('p')
  function select(mode){
   try{localStorage.setItem(key(),mode)}
   catch{status.textContent='Storage unavailable. Allow site storage to save your preference.';return}
   update();renderList();status.textContent='Saved on this device. You can change quality for each photo.'
  }
  const hd=btn('HD · Original',()=>select('hd')),standard=btn('Standard · Data Saver',()=>select('standard'))
  function update(){
   hd.setAttribute('aria-pressed',String(preferred()==='hd'))
   standard.setAttribute('aria-pressed',String(preferred()!=='hd'))
  }
  status.setAttribute('role','status')
  d.append(el('h3','','Chat photo quality'),hd,el('p','','Original file up to 10 MB. May contain location and camera metadata.'),standard,el('p','','Up to 1600 pixels on the long edge. Animated images become still photos.'),status)
  update()
 }
 function dimensions(w,h,max=1600){
  if(!(w>0&&h>0)||w*h>48000000||Math.max(w,h)>16384)throw Error('Choose a smaller photo up to 48 megapixels.')
  const r=Math.min(1,max/Math.max(w,h))
  return [Math.max(1,Math.round(w*r)),Math.max(1,Math.round(h*r))]
 }
 async function raster(img,max,type,q){
  const canvas=el('canvas')
  const [w,h]=dimensions(img.naturalWidth,img.naturalHeight,max)
  canvas.width=w;canvas.height=h
  try{
   const ctx=canvas.getContext('2d')
   if(!ctx)throw Error('Photo editor unavailable. Close other apps and retry.')
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
   if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h)}
   ctx.drawImage(img,0,0,w,h)
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,q))
   if(!blob?.size)throw Error('Cannot encode photo. Choose another image.')
   return {blob,w,h}
  }finally{canvas.width=canvas.height=1}
 }
 async function prepare(file,img,mode){
  const w=img.naturalWidth,h=img.naturalHeight
  dimensions(w,h)
  if(mode==='hd'){
   if(file.size>limit)throw Error('HD allows 10 MB. Select Standard or choose a smaller original.')
   return {file,w,h,mode}
  }
  const {blob,w:width,h:height}=await raster(img,1600,file.type==='image/jpeg'?'image/jpeg':'image/webp',.82)
  if(blob.size>limit)throw Error('Photo exceeds 10 MB after resizing. Choose a smaller photo.')
  const ext=blob.type==='image/jpeg'?'jpg':blob.type.split('/')[1]
  const name=file.name.replace(/\.[^./]+$/,'').slice(0,170)+'.'+ext
  return {file:new File([blob],name,{type:blob.type}),w:width,h:height,mode}
 }
 // Preview metadata stays inside the existing encrypted message envelope.
 async function metadata(result,img,once){
  const data={quality:result.mode,bytes:result.file.size,width:result.w,height:result.h}
  if(!once&&data.bytes>256*1024){
   const {blob}=await raster(img,112,'image/jpeg',.62)
   if(blob.size<6144)data.thumb=await readFileData(blob)
  }
  return data
 }
 let dispose
 function reset(){const fn=dispose;dispose=null;fn?.()}
 function scope(){
  const dialog=$('dialog'),urls=[],abort=new AbortController()
  const stop=()=>{if(!dialog.open){reset();$('dialogContent').replaceChildren()}}
  dialog.addEventListener('close',stop)
  dispose=()=>{
   dialog.removeEventListener('close',stop)
   dialog.classList.remove('photo-full','photo-sheet')
   abort.abort()
   for(const url of urls)URL.revokeObjectURL(url)
  }
  return {signal:abort.signal,url(blob){const url=URL.createObjectURL(blob);urls.push(url);return url}}
 }
 function preview(file,snapshot,once=false){
  if(file.size>32*1024*1024)throw Error('Select a photo under 32 MB. HD uploads allow up to 10 MB.')
  const {cid,gen}=snapshot
  if(gen!==generation||cid!==active||!chat()||AppLock.locked())return
  const d=openDialog((once?'View once · ':'Send photo to ')+chat().title),life=scope()
  const img=el('img','send-preview'),info=el('p'),status=el('p','transfer-state'),controls=el('div','photo-quality')
  const bar=el('progress'),owner=user.id
  let current,revision=0,uploading=false,standardFile
  const valid=()=>!life.signal.aborted&&d.isConnected&&$('dialog').open&&gen===generation&&cid===active&&user?.id===owner&&!AppLock.locked()
  const hd=btn('HD',()=>choose('hd')),standard=btn('Standard',()=>choose('standard'))
  hd.title='Keep the original file';standard.title='Resize for lower data use'
  async function choose(mode){
   if(uploading||!valid())return
   const rev=++revision
   current=null;send.disabled=true;bar.hidden=true
   hd.setAttribute('aria-pressed',String(mode==='hd'))
   standard.setAttribute('aria-pressed',String(mode==='standard'))
   info.textContent=mode==='hd'?'Original file, including any location metadata.':'Data Saver · up to 1600 px. Animations become still photos.'
   status.textContent='Preparing photo…'
   try{
    await img.decode()
    if(rev!==revision||!valid())return
    const result=mode==='hd'?await prepare(file,img,mode):await (standardFile??=prepare(file,img,mode))
    if(rev!==revision||!valid())return
    current=result;send.disabled=false
    status.textContent=result.w+' × '+result.h+' · '+size(result.file.size)+' · '+(mode==='hd'?'HD':'Standard')
   }catch(e){
    if(rev===revision&&valid())status.textContent=e.name==='EncodingError'?'Cannot read this image. Try JPG, PNG or WebP.':e.message
   }
  }
  const send=btn(once?'Send for one view':'Send photo',async()=>{
   if(uploading||!current||!valid())return
   const result=current
   uploading=send.disabled=hd.disabled=standard.disabled=true
   let committed=false
   try{
    if(!navigator.onLine)throw Error('Reconnect and tap Send again.')
    status.textContent='Preparing upload…';bar.hidden=false;bar.removeAttribute('value')
    const meta=await metadata(result,img,once)
    if(!valid())return
    const data=await readFileData(result.file)
    if(!valid())return
    const progress=n=>{
     if(!valid())return
     bar.value=n
     status.textContent=(n===100?'Waiting for confirmation…':'Uploading '+n+'%')+' · '+size(result.file.size)
    }
    const attachment={name:once?'One-time image':result.file.name,mime:result.file.type,data,photo:meta}
    const extra=once?{onceKind:'image'}:{body:snapshot.text,reply:snapshot.quote?.id}
    await api('message',{cid,...extra,attachment},{progress,valid})
    committed=true
    if(gen!==generation||user?.id!==owner)return
    if(!once)finishDraft(snapshot)
    if(valid())closeDialog()
    await sync()
    if(gen===generation&&cid===active&&!AppLock.locked())toast('Photo sent')
   }catch(e){
    if(committed){toast('Photo sent. Refresh to see the latest messages.');return}
    if(valid()){bar.hidden=true;status.textContent=e.message||'Photo could not be sent. Check your connection.'}
    else if(gen===generation&&!AppLock.locked())toast('Check the chat before sending this photo again.')
   }finally{uploading=send.disabled=hd.disabled=standard.disabled=false}
  },'primary send-photo')
  img.alt='Photo preview';img.src=life.url(file)
  status.setAttribute('role','status');bar.max=100;bar.hidden=true;bar.setAttribute('aria-label','Upload progress')
  controls.append(standard,hd);d.append(img,controls,info)
  if(once)d.append(el('p','','Each recipient can open this once. They could still capture a copy.'))
  else if(snapshot.text)d.append(el('p','photo-caption',snapshot.text))
  d.append(status,bar,send)
  return choose(preferred())
 }
 function upload(path,options,transfer){
  if(!transfer.valid())throw Error('Chat changed. Reopen the photo to send it.')
  return new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest()
   xhr.open('POST',path);xhr.responseType='json';xhr.timeout=120000
   for(const [name,value] of Object.entries(options.headers))xhr.setRequestHeader(name,value)
   xhr.upload.onprogress=e=>{if(e.lengthComputable&&e.total)transfer.progress(Math.round(100*e.loaded/e.total))}
   xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(Error('Upload unconfirmed. Check the chat and connection before retrying.'))
   xhr.onload=()=>{
    if(xhr.status>=200&&xhr.status<300&&xhr.response)resolve(xhr.response)
    else reject(Object.assign(Error(xhr.response?.error||'Upload unconfirmed. Check the chat before retrying.'),{status:xhr.status}))
   }
   xhr.send(options.body)
  })
 }
 function photoInfo(m){
  const p=m.fileKey?.photo||(!hosted&&{quality:m.photoQuality,bytes:m.photoBytes})
  if(!p||!['standard','hd'].includes(p.quality)||!Number.isSafeInteger(p.bytes)||p.bytes<1||p.bytes>limit)return null
  return p
 }
 function description(m){
  const p=photoInfo(m)
  return p?(p.quality==='hd'?'HD':'Standard')+' · '+size(p.bytes):''
 }
 function item(parent,m,url,defer=true){
  const img=el('img','chat-photo'),p=photoInfo(m)
  img.alt=m.name||'Photo';img.tabIndex=0;img.setAttribute('role','button')
  if(/^Vynk-sticker-[a-z]+[.]png$/.test(m.name)){
   img.classList.add('v-sticker');img.alt=m.name==='Vynk-sticker-text.png'?'Text sticker':'Selfie sticker'
  }
  const thumb=p?.thumb
  if(typeof thumb==='string'&&thumb.length<=8192&&/^\/9j\/[A-Za-z0-9+/]+=*$/.test(thumb)){
   img.onerror=()=>{img.onerror=null;delete img.dataset.thumbnail;Timeline.bind(img,m,url,defer)}
   img.src='data:image/jpeg;base64,'+thumb;img.dataset.thumbnail='true'
  }else Timeline.bind(img,m,url,defer)
  img.onclick=()=>viewer(img,m)
  img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click()}}
  parent.append(img)
  if(p)parent.append(el('small','photo-badge',description(m)))
 }
 function viewer(source,m){
  if(AppLock.locked())return
  const d=openDialog(description(m)||m.name||'Photo'),dialog=$('dialog'),life=scope(),gen=generation
  dialog.classList.add('photo-full','photo-sheet')
  const panel=el('div','zoom-panel'),img=el('img'),controls=el('div','zoom-controls'),status=el('span','transfer-state')
  let scale=1,blob
  function zoom(n){
   scale=Math.max(1,Math.min(5,n));img.style.width=scale*100+'%';img.style.height=scale*100+'%'
   resetZoom.textContent=scale===1?'Fit':Math.round(scale*100)+'%'
  }
  const resetZoom=btn('Fit',()=>zoom(1)),save=btn('Save photo',async()=>{
   if(!blob)return
   save.disabled=true
   try{await Backup.writeFile(blob,m.name||'photo.jpg');status.textContent='Save requested'}
   catch(e){status.textContent=e.message||'Could not save. Check storage access.'}
   finally{save.disabled=false}
  })
  const valid=()=>!life.signal.aborted&&gen===generation&&dialog.open&&!AppLock.locked()
  async function load(){
   retry.hidden=true;save.disabled=true;status.textContent='Downloading…'
   try{
    if(!source.dataset.thumbnail&&source.src.startsWith('blob:'))blob=await (await fetch(source.src,{signal:life.signal})).blob()
    else if(m.fileKey)blob=await sealedBlob(m,n=>{status.textContent='Downloading '+n+'%'},life.signal)
    else{
     const r=await fetch(source.src||apiPath('attachment/'+m.id),{signal:life.signal})
     if(!r.ok)throw Error('Photo unavailable.')
     blob=await r.blob()
    }
    if(!valid())return
    img.src=life.url(blob);await img.decode()
    if(!valid())return
    window.Glass?.photo(source,img)
    save.disabled=false;status.textContent=img.naturalWidth+' × '+img.naturalHeight+' · '+size(blob.size)
   }catch(e){if(valid()){status.textContent='Could not open photo. Check your connection.';retry.hidden=false}}
  }
  const retry=btn('Retry',load)
  img.alt=m.name||'Photo';img.draggable=false
  img.ondblclick=()=>zoom(scale===1?2:1)
  let pinch
  const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)
  panel.addEventListener('touchstart',e=>{if(e.touches.length===2)pinch=scale/Math.max(1,distance(e.touches))},{passive:true})
  panel.addEventListener('touchmove',e=>{if(pinch&&e.touches.length===2){e.preventDefault();zoom(pinch*distance(e.touches))}},{passive:false})
  panel.addEventListener('touchend',()=>{pinch=0})
  controls.append(btn('−',()=>zoom(scale-.5)),resetZoom,btn('+',()=>zoom(scale+.5)),save)
  panel.append(img);d.append(panel,controls,status,retry);zoom(1);load()
 }
 return {preferred,settings,supported,dimensions,prepare,preview,item,viewer,reset,upload,description}
})()

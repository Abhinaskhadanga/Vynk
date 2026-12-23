'use strict'
{
 const quick=btn('',()=>selfieStudio(true),'icon')
 quick.id='instantPhoto';quick.title='Take photo';quick.setAttribute('aria-label',quick.title)
 quick.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>'
 $('message').before(quick)
}
function selfieStudio(quick=false){
 quick=quick===true
 if(!active||!chat())return
 if(call||typeof room!=='undefined'&&room)throw Error('Finish your call before using the camera.')
 pauseVoice()
 const cid=active,gen=generation,d=openDialog(quick?'Photo · '+chat().title:'Camera & stickers')
 const root=el('section','studio'),stage=el('div','studio-stage')
 const video=el('video'),canvas=el('canvas'),status=el('small','','Take a selfie or choose a photo. Only the final image is sent.')
 status.setAttribute('role','status')
 video.playsInline=true;video.muted=true;video.autoplay=true
 video.hidden=canvas.hidden=true
 video.setAttribute('aria-label','Camera preview')
 canvas.setAttribute('aria-label','Edited image preview')
 const picker=el('input')
 picker.type='file';picker.accept='image/*';picker.hidden=true
 const caption=el('input');caption.placeholder='Add sticker text or emoji';caption.maxLength=32
 caption.setAttribute('aria-label','Sticker text')
 const zoom=el('input');zoom.type='range';zoom.min='1';zoom.max='2.5';zoom.step='0.05';zoom.value='1'
 zoom.setAttribute('aria-label','Zoom')
 const frame=el('select'),effect=el('select')
 frame.setAttribute('aria-label','Sticker shape');effect.setAttribute('aria-label','Camera effect')
 for(const [value,label] of Object.entries({circle:'Circle sticker',heart:'Heart sticker',star:'Star sticker',round:'Rounded sticker',photo:'Square photo'}))frame.append(new Option(label,value))
 const filters={Original:'none',Mono:'grayscale(1)',Warm:'sepia(.55) saturate(1.45)',Pop:'saturate(1.9) contrast(1.15)',Dream:'brightness(1.13) contrast(.85) saturate(1.35)',Cool:'hue-rotate(28deg) saturate(1.3)'}
 for(const label of Object.keys(filters))effect.append(new Option(label,label))
 let stream,source,front=!quick,serial=0,sending=false,closed=false,choosing=false
 const valid=()=>!closed&&root.isConnected&&$('dialog').open&&generation===gen&&cid===active&&!AppLock.locked()
 function stop(){
  stream?.getTracks().forEach(t=>t.stop());stream=null
  video.srcObject=null;video.hidden=true
 }
 function release(){
  if(closed)return
  closed=true;serial++;stop();stopFill();previous=null;original=null;source=null;canvas.width=0
  observer.disconnect()
  document.removeEventListener('visibilitychange',visibility)
  window.removeEventListener('pagehide',release)
  $('dialog').removeEventListener('close',release)
 }
 function visibility(){
  if(document.hidden&&!choosing){if(valid())closeDialog();release()}
  if(!document.hidden)choosing=false
 }
 const observer=new MutationObserver(()=>{if(!valid())release()})
 function current(token){return valid()&&serial===token}
 const ctx=canvas.getContext('2d')
 function draw(){
  if(!source)return
  const type=frame.value,n=type==='photo'?Math.max(1024,Math.min(source.width,1536)):512
  canvas.width=canvas.height=n
  ctx.save()
  ctx.scale(n/512,n/512)
  ctx.beginPath()
  if(type==='heart'){
   ctx.moveTo(256,472);ctx.bezierCurveTo(215,430,20,298,20,157)
   ctx.bezierCurveTo(20,25,187,0,256,114)
   ctx.bezierCurveTo(325,0,492,25,492,157)
   ctx.bezierCurveTo(492,298,297,430,256,472);ctx.closePath()
  }else if(type==='star'){
   for(let i=0;i<10;i++){
    const a=i*Math.PI/5-Math.PI/2,r=i%2?157:242
    ctx.lineTo(256+r*Math.cos(a),260+r*Math.sin(a))
   }
   ctx.closePath()
  }else if(type==='round'&&ctx.roundRect)ctx.roundRect(16,16,480,480,82)
  else if(type==='photo')ctx.rect(0,0,512,512)
  else ctx.arc(256,256,238,0,Math.PI*2)
  ctx.save();ctx.clip()
  const side=Math.min(source.width,source.height)/Number(zoom.value)
  ctx.filter=filters[effect.value]
  ctx.drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,512,512)
  ctx.restore()
  if(type!=='photo'){
   ctx.lineWidth=11;ctx.strokeStyle='white';ctx.lineJoin='round';ctx.stroke()
  }
  const text=caption.value.trim()
  if(text){
   ctx.font='bold 49px sans-serif';ctx.textAlign='center';ctx.lineJoin='round'
   ctx.lineWidth=12;ctx.strokeStyle='#132339';ctx.fillStyle='white'
   ctx.strokeText(text,256,426,434);ctx.fillText(text,256,426,434)
  }
  ctx.restore()
  send.textContent=type==='photo'?'Review photo':'Send sticker'
 }
 // A nearest-prototype classifier trained from the user's taps, entirely on device.
 const ai=el('div','geo-panel'),style=el('select'),guide=el('small'),tool=el('div','studio-row')
 style.setAttribute('aria-label','AI background')
 for(const name of ['Blur background','Midnight','Mint','Sunset'])style.append(new Option(name,name))
 let original=null,samples=[],keep=true
 const mark=()=>{
  guide.textContent=(keep?'Tap the subject to keep.':'Tap the background to replace.')+' Subject '+samples.filter(s=>s.keep).length+' · Background '+samples.filter(s=>!s.keep).length
 }
 const resetAI=()=>{
  if(original)source=original
  original=null;samples=[];ai.hidden=true;keep=true;zoom.disabled=false
 }
 const edit=btn('AI background',()=>{
  if(!source)return
  if(!ai.hidden){resetAI();refresh();return}
  original=source;frame.value='photo';zoom.value='1';zoom.disabled=true;effect.value='Original'
  ai.hidden=false;mark();refresh()
 })
 ai.hidden=true
 function segment(){
  if(!original||!samples.some(s=>s.keep)||!samples.some(s=>!s.keep))return
  const n=256,mask=el('canvas')
  mask.width=mask.height=n
  const mc=mask.getContext('2d')
  mc.drawImage(original,0,0,n,n)
  const image=mc.getImageData(0,0,n,n),p=image.data
  const prototypes=samples.map(s=>{
   const c=[0,0,0]
   for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
    const pos=4*((s.y+j)*n+s.x+i)
    for(let b=0;b<3;b++)c[b]+=p[pos+b]/25
   }
   return {...s,c}
  })
  for(let i=0;i<p.length;i+=4){
   const x=(i/4)%n,y=Math.floor(i/(4*n))
   let fg=Infinity,bg=Infinity
   for(const s of prototypes){
    const dist=(p[i]-s.c[0])**2+(p[i+1]-s.c[1])**2+(p[i+2]-s.c[2])**2+.06*((x-s.x)**2+(y-s.y)**2)
    if(s.keep)fg=Math.min(fg,dist)
    else bg=Math.min(bg,dist)
   }
   p[i+3]=255*Math.min(1,Math.max(0,.5+3*(bg-fg)/(fg+bg+1)))
  }
  mc.putImageData(image,0,0)
  const out=el('canvas'),w=original.width
  out.width=out.height=w
  const c=out.getContext('2d')
  c.drawImage(original,0,0)
  c.globalCompositeOperation='destination-in'
  c.filter='blur(2px)';c.drawImage(mask,0,0,w,w)
  c.globalCompositeOperation='destination-over'
  if(!style.selectedIndex){
   c.filter='blur('+Math.max(4,w/30)+'px)'
   c.drawImage(original,-w*.1,-w*.1,w*1.2,w*1.2)
  }else{
   c.filter='none';c.fillStyle=['','#131538','#91ead0','#ff9974'][style.selectedIndex];c.fillRect(0,0,w,w)
  }
  source=out;refresh()
 }
 canvas.onclick=e=>{
  if(!original||ai.hidden||sending||!valid())return
  const rect=canvas.getBoundingClientRect(),pos=v=>Math.max(2,Math.min(253,Math.floor(v*256)))
  if(samples.length>=24){guide.textContent='24 samples reached. Undo a sample or reset.';return}
  samples.push({x:pos((e.clientX-rect.left)/rect.width),y:pos((e.clientY-rect.top)/rect.height),keep})
  if(samples.length===1)keep=!keep
  mark();segment()
 }
 style.onchange=segment
 tool.append(btn('Keep',()=>{keep=true;mark()}),btn('Replace',()=>{keep=false;mark()}),btn('Undo',()=>{
  samples.pop();source=original;refresh();segment();mark()
 }),btn('Reset',()=>{resetAI();refresh()}))
 ai.append(guide,style,tool,el('small','','Add taps on missed colours to refine. Similar colours can blend. Only the preview is sent.'))
 // Paint in model coordinates and composite only the selected area at export resolution.
 const fillPanel=el('div','geo-panel'),brush=el('input'),marks=el('canvas'),notice=el('small')
 let fillWorker=null,fillTimer,stroke=null,previous=null
 marks.width=marks.height=512;marks.className='fill-mask'
 marks.hidden=fillPanel.hidden=true
 marks.setAttribute('aria-label','Paint over the object to remove')
 brush.type='range';brush.min='8';brush.max='125';brush.value='55'
 brush.setAttribute('aria-label','Brush size')
 const ink=marks.getContext('2d',{willReadFrequently:true})
 const clearMarks=()=>{stroke=null;ink.clearRect(0,0,512,512)}
 const stopFill=()=>{
  clearTimeout(fillTimer);fillWorker?.terminate();fillWorker=null
 }
 function fillMode(on){
  stopFill();clearMarks()
  marks.hidden=fillPanel.hidden=!on
  for(const control of [edit,openFill,row,tools,zoom,caption,send])control.hidden=on
  if(!on){previous=null;refresh();return}
  frame.value='photo';effect.value='Original';zoom.value='1'
  draw();notice.textContent='Paint over a small object, including its edges. First use downloads about 40 MB. Your photo stays on this device until you send it.'
  generate.disabled=false;undoFill.disabled=true
 }
 const openFill=btn('Generative erase',()=>{if(source&&!sending&&valid()){resetAI();fillMode(true)}})
 const paint=e=>{
  if(fillWorker||stroke?.id!==e.pointerId)return
  const rect=marks.getBoundingClientRect()
  const x=512*(e.clientX-rect.left)/rect.width,y=512*(e.clientY-rect.top)/rect.height
  ink.strokeStyle='#da38ff';ink.lineCap='round';ink.lineWidth=Number(brush.value)
  ink.beginPath();ink.moveTo(stroke.x??x-.01,stroke.y??y);ink.lineTo(x,y);ink.stroke()
  stroke={id:e.pointerId,x,y}
 }
 marks.onpointerdown=e=>{
  if(fillWorker||!e.isPrimary)return
  marks.setPointerCapture(e.pointerId);stroke={id:e.pointerId};paint(e)
 }
 marks.onpointermove=paint
 marks.onpointerup=e=>{paint(e);stroke=null}
 marks.onlostpointercapture=()=>{stroke=null}
 const undoFill=btn('Undo fill',()=>{
  if(!previous||fillWorker)return
  source=previous;previous=null;undoFill.disabled=true;clearMarks();draw();notice.textContent='Previous image restored.'
 })
 const generate=btn('Generate fill',()=>{
  if(!source||fillWorker||!valid())return
  const alpha=ink.getImageData(0,0,512,512).data,mask=new Uint8Array(512*512)
  let count=0
  for(let i=0;i<mask.length;i++){
   if(alpha[i*4+3]>0)count++
   else mask[i]=255
  }
  if(!count||count>mask.length*.55){notice.textContent='Select a smaller area, between a brush mark and half the photo.';return}
  const tile=el('canvas');tile.width=tile.height=512
  const tc=tile.getContext('2d')
  tc.drawImage(source,0,0,512,512)
  const pixels=tc.getImageData(0,0,512,512).data
  let worker
  try{worker=fillWorker=new Worker('/fill-worker.js')}catch{notice.textContent='Editor unavailable. Update WebView and try again.';return}
  generate.disabled=true
  const done=message=>{
   if(worker!==fillWorker)return
   stopFill();generate.disabled=false;notice.textContent=message
  }
  fillTimer=setTimeout(()=>done('Editor timed out. Retry on Wi-Fi or on another device.'),240000)
  worker.onerror=()=>done('Editor unavailable. Update Android System WebView or try a current browser.')
  worker.onmessage=({data})=>{
   if(worker!==fillWorker||!valid())return
   if(data.progress){notice.textContent=data.progress;return}
   if(data.error){done(data.error);return}
   try{
    const out=el('canvas'),w=source.width;out.width=out.height=w
    const c=out.getContext('2d')
    tc.putImageData(new ImageData(data.pixels,512,512),0,0)
    tc.globalCompositeOperation='destination-in';tc.drawImage(marks,0,0)
    c.drawImage(source,0,0);c.drawImage(tile,0,0,w,w)
    previous=source;source=out;clearMarks();draw();undoFill.disabled=false
    done('Review the generated area. Tap Done to return to the photo editor.')
   }catch{done('Unable to apply fill. Try a smaller photo.')}
  }
  worker.postMessage({pixels,mask},[pixels.buffer,mask.buffer])
 },'primary')
 const actions=el('div','studio-row')
 actions.append(btn('Clear brush',()=>{if(!fillWorker)clearMarks()}),undoFill,btn('Done',()=>fillMode(false)))
 notice.setAttribute('role','status')
 fillPanel.append(notice,brush,generate,actions)
 function refresh(){
  openFill.hidden=!source;edit.hidden=!source;edit.textContent=ai.hidden?'AI background':'Show original'
  const live=!!stream
  canvas.hidden=!source;stage.hidden=!source&&!live
  video.hidden=!live;instant.hidden=!quick||!live;capture.hidden=flip.hidden=!live
  frame.hidden=zoom.hidden=caption.hidden=send.hidden=!source
  take.hidden=live
  take.textContent=source?'Retake':'Open camera'
  video.style.filter=filters[effect.value]
  if(source)draw()
 }
 function freeze(image,w,h,mirror){
  if(!w||!h)throw Error('Camera is still starting. Try again.')
  const s=Math.min(w,h),out=document.createElement('canvas')
  const side=Math.min(1536,s);out.width=out.height=side
  const c=out.getContext('2d')
  if(mirror){c.translate(side,0);c.scale(-1,1)}
  c.drawImage(image,(w-s)/2,(h-s)/2,s,s,0,0,side,side)
  resetAI();source=out;stop();zoom.value='1';refresh()
  status.textContent='Preview · '+chat().title
 }
 async function camera(){
  if(sending)return
  const token=++serial;stop();resetAI();source=null;refresh()
  status.textContent='Starting camera…'
  try{
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:front?'user':'environment'},width:{ideal:1280}},audio:false})
   if(!current(token)||document.hidden||call){next.getTracks().forEach(t=>t.stop());return}
   stream=next
   const facing=stream.getVideoTracks()[0].getSettings?.().facingMode
   const mirror=facing?facing==='user':front
   video.dataset.mirror=String(mirror);video.style.transform=mirror?'scaleX(-1)':'none'
   video.srcObject=stream;refresh();await video.play()
   if(current(token))status.textContent=quick?'Square photo · Send to '+chat().title:'Choose an effect, then capture.'
  }catch{if(current(token)){stop();refresh();status.textContent='Camera unavailable. Check camera access or choose a photo.'}}
 }
 const take=btn('Open camera',camera,'primary')
 const flip=btn('Switch camera',()=>{front=!front;return camera()})
 const capture=btn('Capture',()=>freeze(video,video.videoWidth,video.videoHeight,video.dataset.mirror==='true'),'primary')
 const instant=btn('Capture & review',()=>{
  if(!valid()||!stream||sending||document.hidden)return
  frame.value='photo'
  freeze(video,video.videoWidth,video.videoHeight,video.dataset.mirror==='true')
  send.click()
 },'primary')
 if(quick)frame.value='photo'
 const choose=btn('Choose photo',()=>{
  if(sending)return
  serial++;stop();refresh();choosing=true;picker.click()
 })
 picker.oncancel=()=>{choosing=false}
 picker.onchange=async()=>{
  choosing=false
  const file=picker.files[0];picker.value=''
  if(!file||!valid())return
  if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>15728640){status.textContent='Choose a JPEG, PNG or WebP up to 15 MB.';return}
  const token=++serial
  let image
  try{
   image=await createImageBitmap(file)
   if(current(token))freeze(image,image.width,image.height,false)
  }catch{if(current(token))status.textContent='Unable to read that photo.'}
  finally{image?.close()}
 }
 const send=btn('Send sticker',async()=>{
  if(!source||!valid()||sending)return
  sending=true
  const type=frame.value,photo=type==='photo'
  const controls=root.querySelectorAll('button,input,select')
  controls.forEach(c=>c.disabled=true)
  try{
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,photo?'image/jpeg':'image/png',.92))
   if(!blob)throw Error('Could not prepare image.')
   if(!valid()||document.hidden)return
   if(photo){
    release()
    return ChatPhotos.preview(new File([blob],'Vynk-photo.jpg',{type:blob.type}),{cid,gen,text:'',quote:null})
   }
   const data=await readFileData(blob)
   if(!valid()||document.hidden)return
   await api('message',{cid,attachment:{name:'Vynk-sticker-'+type+'.png',mime:blob.type,data}})
   if(valid()){release();closeDialog()}
   if(gen===generation)await sync()
  }catch(e){status.textContent=e.message}
  finally{sending=false;controls.forEach(c=>c.disabled=false)}
 },'primary')
 for(const control of [effect,frame,zoom,caption])control.oninput=refresh
 const row=el('div','studio-row'),tools=el('div','studio-row')
 row.append(take,instant,capture,flip,choose);tools.append(effect,frame)
 stage.append(video,canvas,marks);root.append(stage,status,row,edit,openFill,fillPanel,ai,tools,zoom,caption,send,picker)
 d.append(root);refresh()
 observer.observe(d,{childList:true})
 $('dialog').addEventListener('close',release)
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('pagehide',release)
 if(quick)camera()
}

function stickerPack(uid, storage) {
  if (!uid) throw Error('Sign in first')
  const key = 'vynk.textPack.v1.' + encodeURIComponent(uid)
  const colors = ['#5925bc', '#006d63', '#be2654', '#183654']
  function clean(value) {
    const text = String(value?.text ?? '').replace(/\s+/gu,' ').trim()
    const tone = value?.tone
    if (!text || [...text].length > 32 || !Number.isInteger(tone) || !colors[tone])
      throw Error('Choose a colour and enter 1–32 characters.')
    return {text,tone}
  }
  function list() {
    const data = JSON.parse(storage.getItem(key) || '[]')
    if (!Array.isArray(data)) throw Error('Cannot read sticker pack.')
    return data.map(clean)
  }
  function change(item, remove=false) {
    const v = clean(item)
    const pack = list().filter(x => x.text !== v.text || x.tone !== v.tone)
    if (!remove) pack.unshift(v)
    if (pack.length > 24) throw Error('Remove a sticker to make space.')
    storage.setItem(key, JSON.stringify(pack))
    return pack
  }
  function draw(canvas, item) {
    const {text,tone} = clean(item)
    canvas.width = canvas.height = 512
    const c = canvas.getContext('2d')
    const words = text.split(' ')
    let rows, size
    for (size=112; size>=20; size-=2) {
      c.font = '900 ' + size + 'px sans-serif'
      rows = ['']
      for (const word of words) {
        const i = rows.length-1
        const next = (rows[i]+' '+word).trim()
        if (rows[i] && c.measureText(next).width > 416) rows.push(word)
        else rows[i] = next
      }
      if (rows.length*size*1.32 <= 392 &&
          rows.every(s => c.measureText(s).width <= 416)) break
    }
    const step = size*1.32
    const height = Math.min(476, rows.length*step+64)
    c.beginPath()
    c.roundRect(16,256-height/2,480,height,60)
    c.fillStyle = colors[tone]
    c.fill()
    c.strokeStyle = '#fff'
    c.lineWidth = 12
    c.stroke()
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    rows.forEach((s,i)=>c.fillText(s,256,256+step*(i-(rows.length-1)/2),416))
    canvas.setAttribute('aria-label',text)
  }
  return {clean,list,change,draw}
}
function textStudio(suggestion){
 const source=suggestion?.item?suggestion:null
 const uid=user.id,cid=active,gen=generation
 const current=()=>user?.id===uid&&generation===gen&&cid===active&&!AppLock.locked()&&!document.hidden
 openTextStickers({uid,cid,current,initial:source?.item,async send(cid,blob,check){
  const data=await readFileData(blob)
  check()
  await api('message',{cid,attachment:{name:'Vynk-sticker-text.png',mime:blob.type,data}})
  if(source&&current()&&$('message').value===source.original){
   const rest=source.original.slice(0,source.offset)
   $('message').value=rest.trim()?rest:''
   $('message').oninput()
  }
  if(current())await sync()
 }})
}
function openTextStickers({uid,cid,current,initial,send}) {
  const d = openDialog('Text stickers')
  function add(parent,tag,label) {
    const e = document.createElement(tag)
    if (label) e.textContent = label
    parent.append(e)
    return e
  }

  const canvas = add(d,'canvas')
  canvas.style.cssText = 'display:block;width:56%;margin:auto'
  const input = add(d,'input')
  input.placeholder = 'Type up to 32 characters'
  input.setAttribute('aria-label','Sticker text')
  input.style.cssText = 'box-sizing:border-box;width:100%;padding:12px;background:#edf2fa;color:#17213a;border:0;border-radius:10px;font-size:16px'
  const select = add(d,'select')
  select.style.cssText='min-height:44px;width:100%;margin:8px 0;border-radius:12px;padding:6px'
  select.setAttribute('aria-label','Sticker colour')
  for (const name of ['Grape','Mint','Berry','Midnight']) add(select,'option',name)
  const msg = add(d,'div')
  msg.setAttribute('role','status')
  const actions = add(d,'div')
  add(d,'small','Saved as plain text on this device only')
  const shelf = add(d,'div')
  let busy = false
  const pack = stickerPack(uid,{
    getItem:key=>localStorage.getItem(key),
    setItem:(key,v)=>localStorage.setItem(key,v)
  })
  const value = ()=>pack.clean({text:input.value,tone:select.selectedIndex})
  function check() {
    if (!$('dialog').open || !input.isConnected || !current(uid,cid)) {
      if(input.isConnected)closeDialog()
      throw Error('Chat changed.')
    }
  }
  function button(parent,title,act) {
    const b = add(parent,'button',title)
    b.type = 'button'
    b.style.cssText = 'min-height:44px;background:#edf2fa;color:#372063;margin:3px;padding:9px;border:0;border-radius:12px;overflow-wrap:anywhere;max-width:95%'
    b.onclick = async ()=>{
      if (busy) return
      try { check(); await act() } catch(e) { msg.textContent=e.message }
    }
    return b
  }
  function preview() {
    canvas.width = 512
    canvas.removeAttribute('aria-label')
    msg.textContent = ''
    try { pack.draw(canvas,value()) } catch(e) { msg.textContent=e.message }
  }
  function render() {
    shelf.replaceChildren()
    try {
      for (const item of pack.list()) {
        const row = add(shelf,'div')
        button(row,item.text,()=>{
          input.value=item.text
          select.selectedIndex=item.tone
          preview()
        })
        button(row,'Remove',()=>{pack.change(item,true);render()})
      }
    } catch(e) { msg.textContent='Saved stickers unavailable on this device.' }
  }
  input.oninput = select.onchange = preview
  button(actions,'Save',()=>{pack.change(value());render()})
  const submit = button(actions,'Send',async()=>{
    pack.draw(canvas,value())
    busy = true
    input.disabled = select.disabled = submit.disabled = true
    try {
      const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if (!blob) throw Error('Image export failed.')
      check()
      await send(cid,blob,check)
      if(input.isConnected)closeDialog()
    } finally {
      busy = false
      input.disabled = select.disabled = submit.disabled = false
    }
  })
  submit.style.background = '#5925bc'
  submit.style.color = 'white'
  button(actions,'Close',()=>closeDialog())

  render()
  if(initial){input.value=initial.text;select.selectedIndex=initial.tone;preview()}else input.focus()
}
function groupTag(){
 const c=chat(),gen=generation,d=openDialog('My group tag'),i=el('input')
 i.placeholder='Example • Team captain'
 i.maxLength=30
 i.value=c.people.find(p=>p.id===user.id)?.tag||''
 d.append(el('p','','Self-chosen labels are visible to this group and stored on the server. Leave blank to remove yours.'),i,btn('Save tag',async()=>{
  if(gen!==generation||active!==c.id||AppLock.locked())return
  await api('group-tag',{cid:c.id,tag:i.value})
  if(i.isConnected)closeDialog()
  await sync()
 },'primary'))
 for(const p of c.people)if(p.tag)d.append(el('p','',p.name+' · '+p.tag))
 i.focus()
}
function createEvent(){
 const cid=active,gen=generation,d=openDialog('Create event'),title=el('input'),when=el('input')
 title.maxLength=80;title.placeholder='Event name'
 when.type='datetime-local'
 const date=new Date(Date.now()+3600000)
 when.value=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
 d.append(title,el('p','','Starts in your local time • 1 hour'),when,btn('Send invitation',async()=>{
  if(gen!==generation||active!==cid||AppLock.locked())return
  const time=new Date(when.value),name=title.value.trim()
  if(!name||!(+time>Date.now())||time.getFullYear()>9999)throw Error('Enter a name and a future start time.')
  await api('message',{cid,body:'📅 '+name+'\n'+time.toISOString()})
  if(title.isConnected)closeDialog()
  await sync()
 },'primary'))
}
function eventCard(b,m){
 if(m.deleted||m.kind!=='text')return false
 const match=/^📅 ([^\r\n\x00-\x1f]{1,80})\n(\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z)$/.exec(m.body)
 if(!match)return false
 const title=match[1],start=Date.parse(match[2])
 if(!Number.isFinite(start))return false
 const info=new Date(start).toLocaleString()
 const card=btn('',()=>{
  const d=openDialog('Event reminder'),sel=el('select')
  for(const [value,label] of [[10,'10 minutes before'],[30,'30 minutes before'],[60,'1 hour before'],[1440,'1 day before']]){
   const option=el('option','',label);option.value=value;sel.append(option)
  }
  const saveCalendar=async()=>{
   if(!sel.isConnected||AppLock.locked())return
   const minutes=Number(sel.value)
   if(start-minutes*60000<Date.now())throw Error('Reminder time is already past.')
   await Backup.writeFile(new Blob([eventFile(title,start,minutes,m.id)],{type:'text/calendar;charset=utf-8'}),'Vynk-event.ics')
   if(sel.isConnected)closeDialog()
  }
  const native=navigator.userAgent.includes('VynkCalendar/1')
  d.append(el('strong','',title),el('p','',info+' • 1 hour'),sel,el('p','','Your calendar will receive the title and time. Set or confirm the alert before saving there. Later chat edits and deletions won’t change your calendar.'),btn(native?'Open calendar':'Download calendar file',()=>{
   if(AppLock.locked()||!sel.isConnected)return
   const minutes=Number(sel.value)
   if(start<=Date.now())throw Error('This event has already started.')
   if(start-minutes*60000<Date.now())throw Error('Choose a shorter reminder time.')
   if(native){
    if(prompt('ConnectChat.calendar',JSON.stringify({title,start,minutes}))!=='ok')throw Error('No calendar available. Check your calendar app.')
   }else return saveCalendar()
   closeDialog()
  },'primary'))
  if(native)d.append(btn('Save calendar file instead',saveCalendar))
 },'geo-card')
 card.append(el('strong','','📅 '+title),el('span','',info),el('small','',start>Date.now()?'Set reminder':'Past event'))
 b.append(card)
 return true
}
function eventFile(title,start,minutes,id){
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace('.000Z','Z').replace(/\.\d+Z$/,'Z')
 let line='SUMMARY:',summary=''
 for(const ch of title.replace(/[\\;,]/g,'\\$&')){
  if(new TextEncoder().encode(line+ch).length>74){summary+=line+'\r\n';line=' '}
  line+=ch
 }
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Vynk//Events//EN','BEGIN:VEVENT','UID:'+String(id).replace(/[^a-z0-9-]/gi,'')+'@vynk', 'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(start),'DTEND:'+stamp(start+3600000),summary+line,'BEGIN:VALARM','TRIGGER:-PT'+minutes+'M','ACTION:DISPLAY','DESCRIPTION:Event reminder','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

// Build suggestions locally. A preview must be confirmed before attaching it.
;(()=>{
 const moods={
  '😀':['Hello!','Good day'],'😂':['LOL','Too funny!'],'❤️':['Love you','With love'],'👍':['Got it','Looks good'],
  '🙏':['Thank you','Namaste'],'🎉':['Congrats!','Celebrate!'],'🔥':['On fire','Amazing!'],'😍':['So cute','Love it'],
  '😢':['Miss you','Big hug'],'🤔':['Thinking…','Hmm…'],'👋':['Hello','See you'],'✅':['Done','All set'],
  '💚':['With love','Thank you'],'😎':['Cool','Nice!'],'🥳':['Happy birthday','Party time'],'✨':['Shine','Beautiful'],
  '😊':['Thank you','So happy'],'🤣':['Haha!','LOL'],'👏':['Well done','Bravo'],'😘':['Love you','Kisses']
 }
 const bar=el('div','sticker-hints')
 bar.hidden=true
 bar.setAttribute('aria-label','Sticker suggestions')
 $('emojiPanel').before(bar)
 window.refreshStickers=()=>{
  bar.hidden=true;bar.replaceChildren()
  if(!active||!user||AppLock.locked())return
  const original=$('message').value
  if(!original||original.charCodeAt(original.length-1)<128)return
  const match=original.match(/(?:\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*$/u)
  if(!match)return
  const emoji=match[0],cid=active,gen=generation
  if([...emoji].length>25)return
  const names=moods[emoji.replace(/\p{Emoji_Modifier}/gu,'')]||[]
  const items=[{text:emoji,tone:0},...names.map((n,i)=>({text:n+' '+emoji,tone:i+1}))]
  try{
   const saved=stickerPack(user.id,localStorage).list().filter(x=>x.text.includes(emoji))
   items.unshift(...saved.slice(0,2))
  }catch{}
  const used=new Set()
  bar.append(el('small','','Stickers'))
  for(const item of items){
   if(used.has(item.text))continue
   used.add(item.text)
   const b=btn(item.text,()=>{
    if(active!==cid||generation!==gen||$('message').value!==original||AppLock.locked())return
    textStudio({item,original,offset:match.index})
   },'hint-chip tone'+item.tone)
   b.setAttribute('aria-label','Preview sticker '+item.text)
   bar.append(b)
  }
  const hide=btn('×',()=>{bar.hidden=true},'icon')
  hide.setAttribute('aria-label','Dismiss sticker suggestions')
  bar.append(hide);bar.hidden=false
 }
})()

async function manageStorage(){
 const cid=active,uid=user.id,gen=generation,info={}
 const d=openDialog('Manage storage'),panel=el('div','geo-panel')
 const valid=()=>panel.isConnected&&$('dialog').open&&generation===gen&&active===cid&&user?.id===uid&&!AppLock.locked()
 d.append(panel)
 panel.append(el('p','','Checking restored media…'))
 const db=await Backup.dbOpen()
 let files
 try{
  const rows=await Timeline.read(db,uid,cid,info)
  files=rows.flatMap((r,index)=>r.media?[{index,name:r.file||'Attachment',time:r.time,size:r.media.blob.size,type:r.type?.split('/')[0]||'file'}]:[]).sort((a,b)=>b.size-a.size)
 }finally{db.close()}
 if(!valid())return
 const format=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'
 const total=items=>format(items.reduce((sum,f)=>sum+f.size,0))
 panel.replaceChildren(el('strong','',chat().title),el('h3','',total(files)+' · '+files.length+' restored files'),el('p','','Only media restored on this device is counted. Online attachments, downloads and backup files are separate.'))
 if(!files.length){
  panel.append(el('p','','No restored files to remove.'),btn('Browse shared media',()=>collection('media',cid)))
  return
 }
 const selected=new Set(),list=el('div','storage-list'),filter=el('select')
 filter.setAttribute('aria-label','Filter restored media')
 for(const [key,name] of Object.entries({all:'All files · largest first',image:'Photos',video:'Videos',audio:'Audio',file:'Other files'})){
  const o=el('option','',name);o.value=key;filter.append(o)
 }
 const shown=()=>files.filter(f=>filter.value==='all'||(f.type===filter.value)||(filter.value==='file'&&!['image','video','audio'].includes(f.type)))
 const toggle=btn('Select all',()=>{
  const rows=shown(),remove=rows.every(f=>selected.has(f))
  for(const f of rows)remove?selected.delete(f):selected.add(f)
  draw()
 })
 const review=btn('Review removal',()=>{
  if(!valid()||!selected.size)return
  const count=selected.size
  const confirm=btn('Remove from device',async()=>{
   if(!valid()||confirm.disabled)return
   confirm.disabled=true
   try{
    const db=await Backup.dbOpen()
    try{
     if(!valid())return
     await new Promise((resolve,reject)=>{
      const tx=db.transaction('styles','readwrite'),store=tx.objectStore('styles'),key=Timeline.storageKey(uid,cid)
      const get=store.get(key)
      tx.oncomplete=resolve
      tx.onabort=()=>reject(Error('Storage changed. Reopen Manage storage and try again.'))
      get.onsuccess=()=>{
       const data=get.result
       if(!valid()||!data||data.revision!==info.revision){tx.abort();return}
       for(const f of selected)data.files[f.index]=null
       data.revision=crypto.randomUUID()
       store.put(data,key)
      }
     })
    }finally{db.close()}
    if(generation===gen&&active===cid){
     if(valid())closeDialog()
     await Timeline.load(cid)
     toast('Removed '+count+' local files')
    }
   }finally{confirm.disabled=false}
  },'primary')
  panel.replaceChildren(el('h3','','Remove '+count+' files · '+total([...selected])+'?'),el('p','','This removes selected restored copies from this device. You may need a backup to recover them. Messages and other people’s copies stay in place.'),confirm,btn('Cancel',manageStorage))
 },'primary')
 function update(){
  const rows=shown()
  review.disabled=!selected.size
  review.textContent=selected.size?'Review removal · '+selected.size+' · '+total([...selected]):'Review removal'
  toggle.disabled=!rows.length
  toggle.textContent=rows.length&&rows.every(f=>selected.has(f))?'Deselect all':'Select all'
 }
 function draw(){
  list.replaceChildren()
  for(const f of shown()){
   const label=el('label'),box=el('input'),name=el('span','',f.name)
   box.type='checkbox';box.checked=selected.has(f)
   box.onchange=()=>{box.checked?selected.add(f):selected.delete(f);update()}
   name.append(el('small','',format(f.size)+' · '+date(f.time)))
   label.append(box,name);list.append(label)
  }
  if(!list.childElementCount)list.append(el('p','','No matching files.'))
  update()
 }
 filter.onchange=()=>{selected.clear();draw()}
 panel.append(filter,toggle,list,review);draw()
}

async function accountPanel(){
 const owner=user.id,d=openDialog('Accounts'),box=el('div','geo-panel')
 d.append(box)
 const valid=()=>user?.id===owner&&box.isConnected&&$('dialog').open&&!AppLock.locked()
 const {other}=await api('accounts')
 if(!valid())return
 box.append(el('strong','','Active · @'+user.handle),el('p','','Both accounts stay signed in on this device. Calls and notifications use the active account. Open the other account to sync its messages. App Lock protects both. Signing out ends both sessions.'))
 if(other){
  const change=async action=>{
   if(!valid())return
   if(action==='switch'){
    if(call||typeof room!=='undefined'&&room||VynkLocation.sharing())throw Error('End calls and live location sharing before switching.')
    if(drafts.size&&!confirm('Switching will discard unsent drafts. Switch now?'))return
   }
   if(action==='remove'&&!confirm('Sign @'+other.handle+' out of this device?'))return
   const buttons=box.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   try{
    await api('accounts',{action,owner,other:other.id})
    if(action==='switch'){
     try{localStorage.setItem('vynk-account-change',crypto.randomUUID())}catch{}
     location.replace('/')
    }else if(valid())await accountPanel()
   }finally{buttons.forEach(b=>b.disabled=false)}
  }
  box.append(el('strong','',other.name),btn('Switch to @'+other.handle,()=>change('switch'),'primary'),btn('Remove second account',()=>change('remove')))
 }else{
  const handle=el('input'),pass=el('input'),status=el('small')
  handle.placeholder='Second account username';handle.autocomplete='username'
  pass.type='password';pass.autocomplete='current-password';pass.placeholder='Second account password'
  status.setAttribute('role','status')
  const add=btn('Add account',async()=>{
   if(!valid()||add.disabled)return
   add.disabled=true
   try{
    await api('login',{handle:handle.value.trim(),password:pass.value,owner,addAccount:true})
    if(valid())await accountPanel()
   }catch(e){status.textContent=e.message}finally{pass.value='';add.disabled=false}
  },'primary')
  box.append(el('p','','Sign in with another existing Vynk account.'),handle,pass,add,status)
 }
}
window.addEventListener('storage',e=>{if(e.key==='vynk-account-change')location.reload()})

function transferPanel(){
 const d=openDialog('Transfer chats')
 d.append(el('p','','Sign in as @'+user.handle+' on both devices. Keep the original app until you check your chats on the new device.'),
 el('h3','','History only'),el('p','','Open this screen on both devices. On the old device enter the code displayed on the new one. Only use your own devices.'),
 btn('Transfer with device code',linkedDevices),
 el('h3','','Include media and settings'),el('p','','Create an encrypted transfer file on the old device. Move it by USB or nearby sharing, then open it on the new device. Keep the password separate.'),
 btn('Prepare transfer file',()=>Backup.transfer('transfer')),btn('Receive transfer file',()=>Backup.transfer('restore')),btn('Check transferred data',Backup.compare))
}

// Local retrieval model. Fit a TF-IDF index on labelled multilingual examples
// once per tab. Weighted nearest neighbours vote for a set of editable drafts.
const replyRanker=(()=>{
 const data=[
 ['thanks|thank you|thank you so much|many thanks|appreciate it|धन्यवाद|शुक्रिया|बहुत धन्यवाद|ଧନ୍ୟବାଦ|ଅନେକ ଧନ୍ୟବାଦ',"You're welcome!|Anytime 😊|Happy to help!",'कोई बात नहीं|खुशी हुई 😊|स्वागत है','ସ୍ୱାଗତମ୍|କିଛି ନୁହେଁ 😊|ଖୁସି ଲାଗିଲା'],
 ['call me|can we talk|give me a ring|can you call me|phone me|video call|कॉल करो|फोन करना|बात करें|କଲ୍ କର|ଫୋନ କର|କଥା ହେବା',"Call me now|I'll call you later|Can we text instead?",'अभी कॉल करो|बाद में कॉल करते हैं|मैसेज कर सकते हो?','ଏବେ ଫୋନ କର|ପରେ କଥା ହେବା|ମେସେଜ କରିପାରିବ କି?'],
 ['how are you|how are things|how is it going|how have you been|कैसे हो|आप कैसे हैं|କେମିତି ଅଛ|କେମିତି ଅଛନ୍ତି',"I'm good, you?|Doing well 😊|Let's catch up soon",'ठीक हूँ, तुम कैसे हो?|सब अच्छा है 😊|जल्द बात करते हैं','ଭଲ ଅଛି, ତୁମେ?|ସବୁ ଭଲ 😊|ଶୀଘ୍ର କଥା ହେବା'],
 ['hi|hey|hello|good morning|namaste|hello there|hey there|नमस्ते|नमस्कार|ସୁପ୍ରଭାତ|ନମସ୍କାର','Hey! 👋|How are you?|Good to hear from you','नमस्ते 👋|कैसे हो?|बहुत दिनों बाद!','ନମସ୍କାର 👋|କେମିତି ଅଛ?|ବହୁତ ଦିନ ପରେ!'],
 ['are you free|meet me|lets meet|are you available|when can we meet|see you tomorrow|dinner tonight|lunch today|meeting at|does that work|free this evening|मिलते हैं|कब मिलें|खाली हो|ଭେଟିବା|ଦେଖା ହେବା|ଫ୍ରି ଅଛ','That works for me|Let me check my schedule|Can we pick another time?','ठीक है, मिलते हैं|देखकर बताता हूँ|दूसरे समय मिलें?','ଠିକ୍ ଅଛି, ଭେଟିବା|ଦେଖିକି କହିବି|ଆଉ କେବେ ଭେଟିବା?'],
 ['where are you|how far away|when will you arrive|have you reached|on the way|are you coming|कहाँ हो|पहुंच गए|कब आओगे|କେଉଁଠି ଅଛ|ପହଞ୍ଚିଲ କି|କେବେ ଆସିବ',"I'm on my way|I'll be there soon|I'm running late",'रास्ते में हूँ|जल्द पहुँचूँगा|थोड़ी देर होगी','ବାଟରେ ଅଛି|ଶୀଘ୍ର ପହଞ୍ଚିବି|ଟିକେ ଡେରି ହେବ'],
 ['sorry|my apologies|forgive me|my mistake|apologize|माफ करना|माफ़ कीजिए|क्षमा करें|କ୍ଷମା କର|ଭୁଲ ହେଲା',"No worries|Thanks for telling me|Let's talk about it",'कोई बात नहीं|बताने के लिए शुक्रिया|बात करते हैं','କିଛି ନୁହେଁ|କହିଥିବାରୁ ଧନ୍ୟବାଦ|କଥା ହେବା'],
 ['send the file|share the document|send me photos|please send it|can you share|send pdf|फोटो भेजो|भेज दो|फाइल भेजो|ଫଟୋ ପଠାଅ|ଫାଇଲ ପଠାଅ',"I'll look for it|Which one do you need?|I'll send it later",'देखकर बताता हूँ|कौन सा चाहिए?|बाद में भेज दूँगा','ଖୋଜିକି କହିବି|କେଉଁଟା ଦରକାର?|ପରେ ପଠାଇବି'],
 ['happy birthday|congratulations|congrats|well done|best wishes|बधाई|जन्मदिन मुबारक|ଅଭିନନ୍ଦନ|ଜନ୍ମଦିନର ଶୁଭେଚ୍ଛା','Thank you so much!|That means a lot ❤️|Thanks for the wishes!','बहुत शुक्रिया|दिल से धन्यवाद ❤️|शुभकामनाओं के लिए धन्यवाद','ବହୁତ ଧନ୍ୟବାଦ|ଖୁସି ଲାଗିଲା ❤️|ଶୁଭେଚ୍ଛା ପାଇଁ ଧନ୍ୟବାଦ'],
 ['good night|sleep well|sweet dreams|see you later|bye|talk tomorrow|शुभ रात्रि|कल बात करते हैं|ଶୁଭ ରାତ୍ରି|କାଲି କଥା ହେବା','Talk soon!|Take care|Good night 🌙','फिर बात करेंगे|ख्याल रखना|शुभ रात्रि 🌙','ପରେ କଥା ହେବା|ଯତ୍ନ ନିଅ|ଶୁଭ ରାତ୍ରି 🌙'],
 ['not feeling well|feeling sick|i am unwell|bad day|feeling sad|upset|तबीयत खराब|उदास हूँ|ଦେହ ଖରାପ|ମନ ଭଲ ନାହିଁ',"I'm here for you|Do you want to talk?|How can I help?",'मैं तुम्हारे साथ हूँ|बात करोगे?|कैसे मदद करूँ?','ମୁଁ ତୁମ ସହିତ ଅଛି|କଥା ହେବା କି?|କେମିତି ସାହାଯ୍ୟ କରିବି?']
 ]
 function tokens(text){
  const terms=new Set()
  for(const word of text.normalize().toLowerCase().match(/[\p{L}\p{M}]+/gu)||[]){
   if(['a','the','me','you','can','i','to','it','is','do','we','are','my','please','for'].includes(word))continue
   terms.add(':'+word)
   const w='^'+word+'$'
   for(let i=0;i<w.length-2;i++)terms.add(w.slice(i,i+3))
  }
  return terms
 }
 const docs=data.flatMap(([phrases],id)=>phrases.split('|').map(p=>({id,terms:tokens(p)})))
 const freq=new Map()
 for(const doc of docs)for(const t of doc.terms)freq.set(t,(freq.get(t)||0)+1)
 function vector(terms){
  const v=new Map();let norm=0
  for(const t of terms){
   const w=Math.log(1+docs.length/(freq.get(t)||1))*(t.startsWith(':')?1.6:1)
   v.set(t,w);norm+=w*w
  }
  for(const [k,w] of v)v.set(k,w/Math.sqrt(norm))
  return v
 }
 for(const doc of docs)doc.vec=vector(doc.terms)
 return text=>{
  const query=vector(tokens(text.slice(-380))),scores=data.map(()=>0)
  const nearest=docs.map(({id,vec})=>{
   let sim=0
   for(const [t,w] of vec)sim+=w*(query.get(t)||0)
   return {id,sim}
  }).sort((a,b)=>b.sim-a.sim).slice(0,5)
  if(nearest[0].sim<.29)return null
  for(const {id,sim} of nearest)scores[id]+=sim**3
  const id=scores.indexOf(Math.max(...scores)),lang=/[\u0b00-\u0b7f]/.test(text)?3:/[\u0900-\u097f]/.test(text)?2:1
  const choices=data[id][lang].split('|')
  const times=text.match(/\b(?:(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s?[ap]\.?m\b\.?|(?:[01]?\d|2[0-3]):[0-5]\d\b(?!\s?[ap]\.?m))/gi)||[]
 if(id===4&&lang===1){
  if(times.length>1||/\bor\b|\d\s*[-–]\s*\d/i.test(text))return ['Let me check my schedule','Which time works best for you?','Can we pick another time?']
  if(times.length===1)choices[0]=times[0].replace(/([ap]m)\.$/i,'$1')+' works for me'
 }
 return choices
 }
})()
function replyChoices(text){
 const lower=text.toLowerCase().replaceAll('’',"'")
 const lang=/[\u0b00-\u0b7f]/.test(text)?2:/[\u0900-\u097f]/.test(text)?1:0
 if(/\b(?:don'?t|do not|never|can'?t|cannot|no|not|stop|won'?t|unable|cancel(?:led|ed)?)\b|मत |नहीं|मना |ନାହିଁ|କରନି|କରନ୍ତୁ ନାହିଁ/.test(lower)){
  return [["Understood","Thanks for letting me know","Okay, no problem"],['समझ गया','बताने के लिए शुक्रिया','ठीक है'],['ବୁଝିଲି','ଜଣାଇଥିବାରୁ ଧନ୍ୟବାଦ','ଠିକ୍ ଅଛି']][lang]
 }
 const suggestions=replyRanker(text)
 if(suggestions)return suggestions
 const t=text.trim().toLowerCase()
 const language=/[\u0b00-\u0b7f]/.test(t)?2:/[\u0900-\u097f]/.test(t)?1:0
 const choose=(en,hi,od)=>[en,hi,od][language].split('|')
 if(/thank|धन्यवाद|शुक्रिया|ଧନ୍ୟବାଦ/.test(t))return choose("You're welcome!|Anytime 😊|Happy to help!",'कोई बात नहीं|खुशी हुई 😊|स्वागत है','ସ୍ୱାଗତମ୍|କିଛି ନୁହେଁ 😊|ଖୁସି ଲାଗିଲା')
 if(/\b(call|phone|ring)\b|कॉल|फोन|କଲ୍|ଫୋନ/.test(t))return choose("Call me now|I'll call you later|Can we text instead?",'अभी कॉल करो|बाद में कॉल करते हैं|मैसेज कर सकते हो?','ଏବେ ଫୋନ କର|ପରେ କଥା ହେବା|ମେସେଜ କରିପାରିବ କି?')
 if(/how are you|कैसे हो|କେମିତି/.test(t))return choose("I'm good, you?|Doing well 😊|Let's catch up soon",'ठीक हूँ, तुम कैसे हो?|सब अच्छा है 😊|जल्द बात करते हैं','ଭଲ ଅଛି, ତୁମେ?|ସବୁ ଭଲ 😊|ଶୀଘ୍ର କଥା ହେବା')
 if(/\b(hi|hello|hey)\b|नमस्ते|नमस्कार|ନମସ୍କାର/.test(t))return choose('Hey! 👋|How are you?|Good to hear from you','नमस्ते 👋|कैसे हो?|बहुत दिनों बाद!','ନମସ୍କାର 👋|କେମିତି ଅଛ?|ବହୁତ ଦିନ ପରେ!')
 if(/\?|\b(free|meet|available)\b/.test(t))return choose('Yes|Let me check|Can we talk later?','हाँ|एक मिनट|बाद में बात करें?','ହଁ|ଟିକେ ଅପେକ୍ଷା କର|ପରେ କଥା ହେବା?')
 return choose('Got it 👍|Tell me more|Thanks for letting me know','ठीक है 👍|और बताओ|धन्यवाद','ଠିକ୍ ଅଛି 👍|ଆଉ କୁହ|ଧନ୍ୟବାଦ')
}
function smartReplies(m){
 const d=openDialog('Smart replies'),cid=active,gen=generation
 d.append(el('p','',replyRanker(m.body)?'AI suggestions ranked on this device. Pick a draft to review before sending.':'Quick replies · Pick a draft to edit before sending.'))
 for(const text of replyChoices(m.body))d.append(btn(text,()=>{
  const input=$('message')
  if(cid!==active||gen!==generation||AppLock.locked()||m.expires&&m.expires<=Date.now())return
  const live=[...msgs,...older].find(x=>x.id===m.id)
  if(!live||live.deleted||live.body!==m.body){closeDialog();toast('Message changed. Reopen Smart replies.');return}
  if((reply||input.value)&&!confirm('Replace your current draft?'))return
  input.value=text;input.oninput();reply=m;renderReply();closeDialog();input.focus()
 }))
}

// Run the shipped ranker and the real model with synthetic inputs only.
function deviceAICheck(){
 if(AppLock.locked())return
 const dialog=openDialog('AI device check'),panel=el('section','geo-panel')
 const replies=el('strong','','Smart replies · Ready'),photo=el('strong','','Generative erase · Ready')
 const status=el('p','','Allow about 40 MB on first use. Keep this window open until both results appear.')
 const pair=el('div','ai-examples'),report=el('p','')
 status.setAttribute('role','status')
 const source=el('canvas'),result=el('canvas')
 for(const [img,label] of [[source,'Sample'],[result,'Result']]){
  const card=el('div')
  img.width=img.height=512;img.setAttribute('aria-label',label)
  card.append(img,el('small','',label));pair.append(card)
 }
 const c=source.getContext('2d')
 c.fillStyle='rgb(30,190,130)';c.fillRect(0,0,512,512)
 c.fillStyle='red';c.fillRect(200,200,112,112)
 const dest=result.getContext('2d')
 let job,timer,started
 const stop=()=>{
  clearTimeout(timer);job?.terminate();job=null
  run.disabled=false;cancel.hidden=true
 }
 function finish(ok,msg){
  stop()
  photo.textContent='Generative erase · '+(ok?'Passed':'Incomplete')
  status.textContent=msg
  report.textContent='Vynk 5.20.0 · '+(navigator.userAgent.includes('ConnectChatAndroid/')?'Android app':'Browser')+' · '+Math.round((performance.now()-started)/1000)+' s'
 }
 const cancel=btn('Cancel check',()=>finish(false,'Check cancelled.'))
 cancel.hidden=true
 const run=btn('Run checks',()=>{
  if(job||!panel.isConnected||AppLock.locked())return
  started=performance.now();run.disabled=true;cancel.hidden=false;report.textContent=''
  dest.clearRect(0,0,512,512)
  const checks=[['Can we meet at 19:30?','19:30 works for me'],['Don’t call me','Understood'],['धन्यवाद','कोई बात नहीं'],['ଫଟୋ ପଠାଅ','ଖୋଜିକି କହିବି']]
  const count=checks.filter(([message,expected])=>replyChoices(message)[0]===expected).length
  replies.textContent='Smart replies · '+(count===checks.length?'Passed':'Failed')+' '+count+'/'+checks.length
  photo.textContent='Generative erase · Running'
  const pixels=c.getImageData(0,0,512,512).data,mask=new Uint8Array(512*512).fill(255)
  for(let y=186;y<326;y++)mask.fill(0,y*512+186,y*512+326)
  try{
   const w=job=new Worker('/fill-worker.js')
   timer=setTimeout(()=>finish(false,'Timed out. Retry on Wi-Fi.'),240000)
   w.onerror=()=>{if(w===job)finish(false,'Editor unavailable. Try updating WebView.')}
   w.onmessage=({data})=>{
    if(w!==job)return
    if(data.progress){status.textContent=data.progress;return}
    if(data.error){finish(false,data.error);return}
    const p=data.pixels
    dest.putImageData(new ImageData(p,512,512),0,0)
    let matches=0
    for(let y=208;y<304;y+=4)for(let x=208;x<304;x+=4){
     const i=(y*512+x)*4
     if(p[i]<110&&p[i+1]>110&&p[i+2]>50)matches++
    }
    const ok=matches>500&&p[0]===30&&p[1]===190&&p[2]===130
    finish(ok,ok?'The model removed the red square. You can share this screen to compare both phones.':'The result differs from the sample expectation. Check the preview and retry.')
   }
   w.postMessage({pixels,mask},[pixels.buffer,mask.buffer])
  }catch{finish(false,'Unable to start the model. Update your browser or Android System WebView.')}
 },'primary')
 const watcher=new MutationObserver(()=>{if(!panel.isConnected)cleanup()})
 function cleanup(){
  stop();watcher.disconnect()
  $('dialog').removeEventListener('close',cleanup)
  document.removeEventListener('visibilitychange',hide)
 }
 function hide(){if(document.hidden&&job)finish(false,'Paused when the app was hidden. Run checks again.')}
 panel.append(el('p','','Checks use sample messages and the image below. No chat, camera or gallery access is needed.'),replies,photo,pair,status,report,run,cancel)
 dialog.append(panel)
 watcher.observe(dialog,{childList:true})
 document.addEventListener('visibilitychange',hide)
 $('dialog').addEventListener('close',cleanup)
}
function openAICheckLink(){if(location.hash==='#ai-check'&&!AppLock.locked()&&!$('dialog').open)deviceAICheck()}
window.addEventListener('DOMContentLoaded',openAICheckLink)
window.addEventListener('hashchange',openAICheckLink)

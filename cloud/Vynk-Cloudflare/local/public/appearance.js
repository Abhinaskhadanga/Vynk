'use strict'
const chatWalls={
 Lagoon:'radial-gradient(ellipse at top left,#7edec7,transparent 65%),linear-gradient(135deg,#286582,#082e40)',
 Dusk:'radial-gradient(ellipse at bottom right,#fbad83,transparent 64%),linear-gradient(155deg,#322d64,#995987)',
 Mist:'linear-gradient(145deg,#d6efe9,#b8c9e7 56%,#f1d9e2)',
 Black:'linear-gradient(#000,#000)'
}
const bubbleChoices=['#c7f6d7','#0d634e','#bfdcff','#30477a','#e3d4ff','#704686','#ffced8','#ffc981']
const validColour=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)
function bubbleInk(value){
 const [r,g,b]=value.slice(1).match(/../g).map(s=>{
  const v=parseInt(s,16)/255
  return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
 })
 return .2126*r+.7152*g+.0722*b>.179?'#000':'#fff'
}
function styleKey(){return 'cc-chat-style:'+user.id}
function readChatStyle(){
 try{
  return cleanChatStyle(JSON.parse(localStorage.getItem(styleKey())||'{}'))
 }catch{return cleanChatStyle({})}
}
function cleanChatStyle(data){
  const wall=Object.hasOwn(chatWalls,data.wall)?data.wall:data.wall==='Photo'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data.photo)?'Photo':'Default'
  return {wall,photo:wall==='Photo'?data.photo:null,dim:Math.max(0,Math.min(80,Number(data.dim)||0)),sent:validColour(data.sent)?data.sent:null,received:validColour(data.received)?data.received:null}
}
function paintChatStyle(node,style){
 const wall=style.wall==='Photo'&&style.photo?'url("'+style.photo+'")':chatWalls[style.wall]
 if(wall){
  const tint='rgba(0,0,0,'+(style.dim||0)/100+')'
  node.style.background='linear-gradient('+tint+','+tint+'),'+wall+' center / cover no-repeat'
 }else node.style.removeProperty('background')
 for(const kind of ['sent','received']){
  const colour=style[kind]
  node.classList.toggle('custom-'+kind,!!colour)
  node.style.setProperty('--'+kind,colour||'')
  node.style.setProperty('--'+kind+'-ink',colour?bubbleInk(colour):'')
 }
}
// Store per-chat photos outside the small localStorage quota used by the default style.
async function individualStyle(owner,cid,value){
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('connectchat-appearance',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('styles')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
 try{
  return await new Promise((resolve,reject)=>{
   const writing=value!==undefined
   const tx=db.transaction('styles',writing?'readwrite':'readonly')
   const store=tx.objectStore('styles'),key=[owner,cid]
   const op=!writing?store.get(key):value===null?store.delete(key):store.put(value,key)
   tx.oncomplete=()=>resolve(op.result)
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
function mergeStyle(defaults,custom){
 if(!custom)return defaults
 return {...(custom.wall==='Default'?defaults:custom),sent:custom.sent||defaults.sent,received:custom.received||defaults.received}
}
let styleRevision=0
async function restoreChatStyle(){
 const version=++styleRevision,owner=user?.id,cid=active
 const base=user?readChatStyle():{}
 paintChatStyle($('messages'),base)
 if(!user||cid==null)return
 try{
  const data=await individualStyle(owner,cid)
  if(data&&version===styleRevision&&user?.id===owner&&active===cid){
   paintChatStyle($('messages'),mergeStyle(base,cleanChatStyle(data)))
  }
 }catch{ /* The default still works if local database access is disabled. */ }
}
window.addEventListener('storage',event=>{
 if(user&&(event.key===styleKey()||event.key===styleKey()+':change'||event.key===null))restoreChatStyle()
})
function selectStyleChat(){
 const d=openDialog('Choose a chat'),search=el('input'),list=el('div','style-chat-list')
 search.type='search';search.placeholder='Search chats';search.setAttribute('aria-label','Search chats')
 function filter(){
  list.replaceChildren()
  const q=search.value.trim().toLowerCase()
  for(const c of chats){
   const who=c.id===user.id+'_'+user.id?'Message yourself':c.other?.handle?'@'+c.other.handle:c.kind==='group'?'Group':'Channel'
   if(!(c.title+' '+who).toLowerCase().includes(q))continue
   list.append(row(c.title,who,'›',0,()=>customizeChats(c),false,chatPhoto(c)))
  }
  if(!list.childElementCount)list.append(el('p','',chats.length?'No matching chats.':'Start a chat to customise it.'))
 }
 search.oninput=filter;d.append(search,list);filter();$('dialog').scrollTop=0
}
async function customizeChats(conversation=null){
 const owner=user.id,cid=conversation?.id,personal=cid!=null
 const d=openDialog(personal?'Style this chat':'Chat style'),panel=el('section','chat-style')
 const base=readChatStyle()
 let draft=base
 if(personal){
  const scope=el('div','style-scope')
  scope.append(el('strong','',conversation.title),el('small','','Only you see these changes on this device.'))
  panel.append(scope)
  const loading=el('p','','Loading chat style…')
  d.append(loading)
  try{draft=cleanChatStyle(await individualStyle(owner,cid)||{})}
  catch{loading.textContent='Allow site storage on this device to customise individual chats.';return}
  if(!loading.isConnected||!$('dialog').open||user?.id!==owner)return
  loading.remove()
 }
 const preview=el('div','messages style-preview')
 preview.setAttribute('aria-label','Chat preview')
 for(const [text,mine] of [['Meet at six?',false],['See you there!',true]]){
  const bubble=el('div','bubble'+(mine?' mine':''))
  bubble.append(el('span','body',text),el('span','meta',mine?'6:02 ✓✓':'6:01'))
  preview.append(bubble)
 }
 const alert=el('div','photo-error'),walls=el('div','wall-options'),picker=el('input')
 alert.setAttribute('role','alert')
 picker.type='file';picker.accept='image/*';picker.hidden=true
 const dimmer=el('label','wall-dim'),range=el('input'),level=el('span')
 range.type='range';range.min=0;range.max=80;range.step=5;range.setAttribute('aria-label','Wallpaper dimming')
 range.oninput=()=>{draft.dim=Number(range.value);refresh()}
 dimmer.append(el('span','','Dim'),range,level)
 const reset=btn('Reset',()=>{Object.assign(draft,{wall:'Default',photo:null,dim:0,sent:null,received:null});alert.textContent='';refresh()},'reset-chat')
 const save=btn('Save',async()=>{
  if(user?.id!==owner||!panel.isConnected)return
  const defaults=!draft.sent&&!draft.received&&draft.wall==='Default'
  if(draft.wall!=='Photo')draft.photo=null
  save.disabled=true
  try{
   if(personal){
    await individualStyle(owner,cid,defaults?null:draft)
    try{localStorage.setItem('cc-chat-style:'+owner+':change',String(Date.now()))}catch{}
   }else if(defaults)localStorage.removeItem(styleKey())
   else localStorage.setItem(styleKey(),JSON.stringify(draft))
  }catch{alert.textContent='Storage is full or unavailable. Choose a smaller photo or free up device storage.';return}
  finally{save.disabled=false}
  if(user?.id!==owner)return
  await restoreChatStyle()
  if(panel.isConnected&&$('dialog').open){closeDialog();toast(personal&&defaults?'Using default chat style':'Chat style saved')}
 },'primary')
 const actions=el('div','style-actions')
 actions.append(reset,btn('Cancel',closeDialog,'cancel-chat'),save)
 const refreshers=[]
 function refresh(){
  paintChatStyle(preview,personal?mergeStyle(base,draft):draft)
  for(const button of walls.children)button.setAttribute('aria-pressed',String(button.dataset.wall===(draft.wall||'Default')))
  dimmer.hidden=!draft.wall||draft.wall==='Default'
  range.value=draft.dim||0;level.textContent=range.value+'%'
  for(const fn of refreshers)fn()
 }
 for(const name of ['Default',...Object.keys(chatWalls),'Photo']){
  const tile=btn('',()=>{
   if(name==='Photo'){picker.click();return}
   draft.wall=name;draft.dim=0;alert.textContent='';refresh()
  },'wall-tile')
  tile.dataset.wall=name
  const chip=el('span','wall-chip',name==='Photo'?'＋':name==='Default'?'↺':'')
  if(chatWalls[name])chip.style.background=chatWalls[name]
  tile.append(chip,el('span','',name));walls.append(tile)
 }
 picker.onchange=async()=>{
  const file=picker.files[0];picker.value=''
  if(!file)return
  for(const button of [...walls.children,save,reset])button.disabled=true
  alert.textContent='Preparing photo…'
  try{
   const photo=await compressPhoto(file,false)
   if(!panel.isConnected)return
   draft.wall='Photo';draft.photo=photo;draft.dim=20;alert.textContent='';refresh()
  }catch(e){alert.textContent=e.message}
  finally{for(const button of [...walls.children,save,reset])button.disabled=false}
 }
 function colours(kind,label){
  const group=el('div','colour-set'),swatches=el('div','bubble-options')
  group.append(el('strong','',label),swatches)
  for(const colour of [null,...bubbleChoices]){
   const option=btn(colour?'':'↺',()=>{draft[kind]=colour;refresh()},'bubble-swatch')
   option.setAttribute('aria-label',label+' '+(colour||'default'))
   if(colour){option.style.background=colour;option.style.color=bubbleInk(colour)}
   refreshers.push(()=>{
    const active=(draft[kind]||null)===colour
    option.setAttribute('aria-pressed',String(active))
    option.textContent=colour?(active?'✓':''):'↺'
   })
   swatches.append(option)
  }
  const custom=el('input','custom-colour')
  custom.type='color';custom.setAttribute('aria-label',label+' custom colour')
  custom.oninput=custom.onchange=()=>{draft[kind]=custom.value;refresh()}
  refreshers.push(()=>{
   custom.value=draft[kind]||base[kind]||'#008069'
   custom.classList.toggle('picked',!!draft[kind]&&!bubbleChoices.includes(draft[kind]))
  })
  swatches.append(custom);panel.append(group)
 }
 panel.append(preview,el('strong','','Wallpaper'),walls,picker,dimmer)
 colours('sent','Sent bubbles');colours('received','Received bubbles')
 const sample=el('section','colour-sample'),shot=el('input'),canvas=el('canvas')
 const pickColour=el('select'),label=el('small','style-note','Tap a plain part of a bubble. Choose the next bubble below.')
 shot.hidden=true;shot.type='file';shot.accept='image/*'
 pickColour.setAttribute('aria-label','Bubble to sample')
 for(const [key,name] of [['sent','Sent bubble'],['received','Received bubble']]){
  const opt=el('option','',name);opt.value=key;pickColour.append(opt)
 }
 const match=btn('Match colours from screenshot',()=>shot.click(),'match-screen')
 const dismiss=btn('Done',()=>{sample.hidden=true;canvas.width=canvas.height=1;match.hidden=false;preview.scrollIntoView({block:'nearest'})},'match-screen')
 sample.append(label,pickColour,canvas,dismiss);sample.hidden=true
 shot.onchange=async()=>{
  const file=shot.files[0];shot.value=''
  if(!file)return
  const url=URL.createObjectURL(file),img=new Image()
  try{
   if(file.size>25*1024*1024||!file.type.startsWith('image/')||file.type.includes('svg'))throw Error()
   img.src=url;await img.decode()
   if(!panel.isConnected)return
   const factor=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight))
   canvas.width=Math.max(1,Math.round(img.naturalWidth*factor));canvas.height=Math.max(1,Math.round(img.naturalHeight*factor))
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
   alert.textContent='';sample.hidden=false;match.hidden=true;pickColour.value='sent'
   sample.scrollIntoView({block:'nearest'})
  }catch{alert.textContent='Choose a JPG or PNG screenshot up to 25 MB.'}
  finally{URL.revokeObjectURL(url)}
 }
 canvas.onclick=e=>{
  const rect=canvas.getBoundingClientRect()
  const scale=Math.min(rect.width/canvas.width,rect.height/canvas.height)
  const x=Math.floor((e.clientX-rect.left-rect.width/2)/scale+canvas.width/2)
  const y=Math.floor((e.clientY-rect.top-rect.height/2)/scale+canvas.height/2)
  if(x<0||y<0||x>=canvas.width||y>=canvas.height)return
  const rgb=canvas.getContext('2d').getImageData(x,y,1,1).data
  const key=pickColour.value
  draft[key]='#'+Array.from(rgb.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('')
  label.textContent=(key==='sent'?'Sent':'Received')+' colour set to '+draft[key]+'. Tap another bubble or choose Done.'
  if(key==='sent')pickColour.value='received'
  refresh()
 }
 panel.append(shot,match,sample)
 panel.append(alert,el('small','style-note',personal?'↺ follows your default for that setting. Reset and save to restore all defaults for this chat.':'Defaults apply on this device unless customised in an individual chat.'),actions)
 d.append(panel);refresh();$('dialog').scrollTop=0
}

async function checkSavedData(){
 const owner=user.id,gen=generation
 const d=openDialog('Check saved data'),panel=el('section','geo-panel')
 d.append(panel)
 const valid=()=>user?.id===owner&&generation===gen&&panel.isConnected&&$('dialog').open&&!AppLock.locked()
 const base=readChatStyle()
 const key=typeof ccIdentity!=='undefined'&&ccIdentity?.privateKey
 panel.append(el('strong','',chats.length+' chats listed'),el('p','',key?'Device encryption key loaded':'Device key not loaded. Check your connection and try again.'),
  el('p','','Theme · '+appearance[1]+'   /   Call route · '+(localStorage.getItem('cc-route')||'auto')),
  el('p','','Preview the wallpaper and bubble colours saved on this device. Open a chat to confirm that older messages are readable.'))
 const choose=el('select'),preview=el('div'),status=el('small')
 choose.setAttribute('aria-label','Wallpaper to check')
 choose.append(new Option('Default appearance',''))
 const items=chats.slice()
 for(const [i,c] of items.entries())choose.append(new Option(c.other?.name||c.title||'Chat '+(i+1),String(i)))
 preview.style.cssText='display:grid;gap:10px;padding:18px;border-radius:14px;border:1px solid var(--line)'
 const sample=(text,kind)=>{
  const b=el('span','',text)
  b.style.cssText='padding:10px 14px;border-radius:15px;justify-self:'+(kind==='sent'?'end':'start')+';background:var(--'+kind+',var(--soft));color:var(--'+kind+'-ink,var(--text))'
  return b
 }
 preview.append(sample('Received','received'),sample('Sent','sent'))
 const open=btn('Open selected chat',()=>{const c=items[Number(choose.value)];if(choose.value&&c){closeDialog();setTab('chats');openChat(c.id)}})
 let seq=0
 async function show(){
  const id=++seq,room=choose.value===''?null:items[Number(choose.value)]
  open.hidden=!room
  preview.hidden=true;preview.style.display='none';status.textContent='Reading saved appearance…'
  try{
   const data=room?await individualStyle(owner,room.id):null
   if(!valid()||seq!==id)return
   const style=data?mergeStyle(base,cleanChatStyle(data)):base
   if(style.photo){
    const image=new Image();image.src=style.photo;await image.decode()
   }
   if(!valid()||seq!==id)return
   paintChatStyle(preview,style)
   preview.hidden=false;preview.style.display='grid'
   status.textContent=(data?'Individual chat':'Default')+' · '+style.wall+' wallpaper'
  }catch{if(valid()&&seq===id)status.textContent='Could not read this wallpaper. Keep your backup and try again.'}
 }
 choose.onchange=show
 panel.append(choose,preview,status,open,btn('Compare with backup',Backup.compare,'primary'),btn('Backup & restore',backupDialog))
 await show()
}

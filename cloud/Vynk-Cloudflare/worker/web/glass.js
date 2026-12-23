'use strict'
;(()=>{
 const path={
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4.5 20c0-7.5 15-7.5 15 0Q12 22 4.5 20Z',
  handle:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 8v6c0 4 6 2 6-2A10 10 0 1 0 17 21',
  lock:'M6 10h12q1.5 0 1.5 1.5v8Q19.5 21 18 21H6q-1.5 0-1.5-1.5v-8Q4.5 10 6 10ZM7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3',
  eye:'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide:'M3 3l18 18M5 6.8 2 12q6 9 14 6M9 5Q16 3 22 12l-2.8 3.3M10 10a3 3 0 0 0 4 4'
 }
 function glyph(key,size=22){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v)
  const p=document.createElementNS(svg.namespaceURI,'path')
  p.setAttribute('d',path[key]);svg.append(p);return svg
 }
 for(const [id,key] of [['authName','user'],['authHandle','handle'],['authPassword','lock']]){
  const input=$(id),field=el('span','field-wrap')
  input.before(field);field.append(glyph(key,20),input)
 }
 document.querySelector('.auth-panel small').prepend(glyph('lock',16))
 const password=$('authPassword'),eye=btn('',()=>reveal(password.type==='password'),'reveal')
 function reveal(on){
  password.type=on?'text':'password'
  eye.replaceChildren(glyph(on?'hide':'eye',21))
  eye.setAttribute('aria-label',on?'Hide password':'Show password')
 }
 password.after(eye);reveal(false)
 $('authForm').addEventListener('submit',()=>reveal(false),true)
 document.querySelector('.auth-tabs').addEventListener('click',()=>reveal(false))

 Object.assign(path,{
  back:'M15.5 4 7.5 12l8 8',send:'M12 20V4m-7 7 7-7 7 7',
  more:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M7.5 12h.2m4.2 0h.2m4.2 0h.2',
  chats:'M21.5 11c0 4.6-4.2 8.1-9.5 8.1a11 11 0 0 1-3.2-.4Q7 20.3 3.5 21l1.4-4.6A7.5 7.5 0 0 1 2.5 11c0-4.5 4.3-8 9.5-8s9.5 3.5 9.5 8Z',
  updates:'M8 2.9a10 10 0 0 0-5 5M2.2 12a10 10 0 1 0 10-10M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0',
  calls:'M5 3h3q.9 0 1.1.8l1.3 3.8q.3.9-.4 1.5l-1.8 1.6q1.8 3.6 5.2 5.2l1.7-1.9q.5-.6 1.4-.3l3.8 1.3q.8.3.8 1.2v2.7q0 2.5-2.8 2.2Q4.6 19.3 2.9 5.6 2.6 3 5 3Z',
  groups:'M13 8a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0M2 19.5c0-7.8 14.8-7.8 14.8 0ZM16 5a3.4 3.4 0 0 1 0 6.7M18 14a5 5 0 0 1 4 5.5h-2',
  settings:'M9.7 2.4h4.6l.6 2.3 2.3 1.4 2.4-.6 2.2 3.8-1.7 1.8v2.1l1.7 1.7-2.2 3.8-2.4-.6-2.3 1.4-.6 2.3H9.7l-.6-2.3-2.3-1.4-2.4.6-2.2-3.8 1.7-1.7v-2.1L2.2 9.3l2.2-3.8 2.4.6 2.3-1.4ZM15.8 12a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 1 1 7.6 0',
  plus:'M12 4v16M4 12h16',close:'M6 6l12 12M18 6 6 18',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.3M3 12h.3M3 18h.3',
  device:'M5 4h14v12H5zM2 20h20',
  check:'M12 2 21 6v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6',
  transfer:'M3 8h17l-5-5M21 16H4l5 5',
  chip:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',shrink:'M4 10h6V4m4 0v6h6M4 14h6v6m4 0v-6h6'
 })
 for(const [id,key] of Object.entries({back:'back',sideMenu:'more',chatMenu:'more',voiceCall:'calls',closeSearch:'close'}))$(id).replaceChildren(glyph(key,23))
 document.querySelector('#compose .send').replaceChildren(glyph('send',25))
 for(const button of document.querySelectorAll('.rail [data-tab]:not(.avatar)'))button.replaceChildren(glyph(button.dataset.tab,25))
 for(const id of ['record','attach','emoji','closeSearch'])$(id).setAttribute('aria-label',$(id).title||'Close search')
 Object.assign(optionPaths,{'Message yourself':path.chats,'Message notifications':optionPaths['Call alerts'],'Chat lists':path.list,Accounts:path.groups,'Linked devices':path.device,'Communities & channels':path.groups,'Transfer chats':path.transfer,'AI device check':path.chip,'Check saved data':path.check,Profile:path.user,'App Lock':path.lock})
 const groups=[
  [['Profile','#147af5'],['Accounts','#6756dc'],['Google sign-in','#397de6'],['Linked devices','#526077']],
  [['Message notifications','#f33c50'],['Call alerts','#20aa68'],['Call connection','#087bea'],['Appearance','#7160e9']],
  [['Privacy & security','#1280ed'],['App Lock','#576377'],['Account recovery','#ee8720'],['Backup & restore','#0e9cd5'],['Check saved data','#1ba676'],['Transfer chats','#4d6aea']],
  [['Message yourself','#21a375'],['Chat lists','#057ceb'],['Starred messages','#f29b03'],['Communities & channels','#9e49ca'],['AI device check','#516ee7'],['Invite a friend','#0c89ce']],
  [['Sign out','#f44250']]
 ]
 const loadList=renderList
 renderList=function(){
  loadList()
  if(!user||!['settings','calls'].includes(tab))return
  const list=$('list'),items=new Map([...list.querySelectorAll(':scope>.setting')].map(n=>[n.dataset.setting,n]))
  const ordered=document.createDocumentFragment()
  for(const group of groups){
   let start=true
   for(const [name,tile] of group){
    const node=items.get(name)
    if(!node)continue
    node.style.setProperty('--tile',tile)
    if(tab==='settings'){
     if(start&&ordered.childElementCount)node.classList.add('group-first')
     ordered.append(node);start=false
    }
   }
  }
  if(ordered.childElementCount)list.append(ordered)
 }
 if(typeof user!=='undefined'&&user)renderList()

 // Sample a slightly underdamped spring once. Web Animations interpolates on the compositor.
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const mobile=matchMedia('(max-width:760px)')
 const running=new WeakMap()
 const points=Array.from({length:31},(_,i)=>{
  const t=i/30*8.4
  return i===30?0:Math.exp(-.79*t)*(Math.cos(.613*t)+1.29*Math.sin(.613*t))
 })
 function cancel(node){running.get(node)?.cancel();running.delete(node)}
 function spring(node,x,y,scaleX=1,scaleY=scaleX,ms=400,fade=false){
  cancel(node)
  if(!node.animate||reduced.matches||document.hidden)return
  const frames=points.map((n,i)=>({
   transform:'translate3d('+x*n+'px,'+y*n+'px,0) scale('+(1+(scaleX-1)*n)+','+(1+(scaleY-1)*n)+')',
   ...(fade?{opacity:Math.min(1,.4+i*.105)}:{})
  }))
  const a=node.animate(frames,{duration:ms,easing:'linear'})
  running.set(node,a)
  a.onfinish=()=>{if(running.get(node)===a)running.delete(node)}
  return a
 }
 function enter(node,dx,dy){
  if(node.id==='conversation')return spring(node,mobile.matches?64:21,0,1,1,390,true)
  if(node.id==='list')return spring(node,0,12,.995,.995,315,true)
  spring(node,0,dy+6,.93,.93,355,true)
 }
 function flip(node,from){
  if(!from?.width||!from?.height||reduced.matches)return
  const to=node.getBoundingClientRect()
  if(!to.width||!to.height)return
  spring(node,from.x+from.width/2-to.x-to.width/2,from.y+from.height/2-to.y-to.height/2,from.width/to.width,from.height/to.height,410)
 }
 const dialog=$('dialog')
 function sheet(d,top){
  cancel(d);d.classList.remove('photo-sheet');d.style.transform=''
  d.scrollTop=0
  const close=top.querySelector('button')
  close.setAttribute('aria-label','Close');close.replaceChildren(glyph('close',20))
  const title=top.querySelector('h2')
  title.id='sheetTitle';d.setAttribute('aria-labelledby','sheetTitle')
  if(mobile.matches){
   const grip=el('div','sheet-grip')
   grip.setAttribute('aria-hidden','true');top.prepend(grip)
   let drag=null
   top.onpointerdown=e=>{
    if(!mobile.matches||!e.isPrimary||e.button!==0||e.target.closest('button,a,input'))return
    cancel(d)
    drag={y:e.clientY,h:d.offsetHeight,delta:0,id:e.pointerId,start:e.timeStamp}
    top.setPointerCapture(e.pointerId)
   }
   top.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return
    const dy=e.clientY-drag.y
    drag.delta=dy>0?dy:Math.max(-16,dy*.12)
    d.style.transform='translate3d(0,'+drag.delta+'px,0)'
   }
   const finish=e=>{
    if(!drag||e.pointerId!==drag.id)return
    const {delta,h,start}=drag;drag=null
    d.style.transform=''
    if(e.type==='pointerup'&&(delta>Math.min(115,h*.28)||delta>42&&delta/(e.timeStamp-start)>.65)){
     closeDialog();return
    }
    spring(d,0,delta)
   }
   top.onpointercancel=top.onpointerup=top.onlostpointercapture=finish
  }
  if(d.open)spring(d,0,mobile.matches?90:15,mobile.matches?1:.965,mobile.matches?1:.965,375,true)
 }
 function photo(source,img){
  if(!source?.isConnected||!dialog.open)return
  const rect=source.getBoundingClientRect()
  cancel(dialog);dialog.classList.add('photo-sheet')
  const start=()=>{if(img.isConnected&&dialog.open)flip(img,rect)}
  if(img.complete&&img.naturalWidth)start()
  else img.addEventListener('load',start,{once:true})
 }
 dialog.addEventListener('close',()=>{if(!dialog.open){cancel(dialog);dialog.classList.remove('photo-sheet');dialog.style.transform=''}})
 Object.assign(path,{
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.2',
  pin:'M15 3l6 6-3 .6-4 4 .5 4L7 10l4 .5 4-4ZM10.5 14l-7 7',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
  archive:'M3 5h18v4H3zM5 9v11h14V9M10 13h4',
  place:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  poll:'M5 21v-9m7 9V4m7 17V8',
  video:'M5 6h9q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V8q0-2 2-2ZM16 10l6-4v12l-6-4',
  media:'M3 4h18v16H3ZM3 16l6-6 6 6 3-3 3 3M16 8h.2',
  data:'M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',
  star:optionPaths['Starred messages'],palette:optionPaths.Appearance,bell:optionPaths['Call alerts'],cloud:optionPaths['Backup & restore']
 })
 const actions=new Map(Object.entries({
  'New group':'groups','New conversation':'chats',Settings:'settings','Call alerts':'bell','Call connection':'calls',
  'Chat lists':'list','Create poll':'poll','Video message':'video','Wallpaper & bubble colours':'palette',
  'Pin conversation':'pin','Unpin conversation':'pin','Mute conversation':'bell','Unmute conversation':'bell',
  'Archive conversation':'archive','Unarchive conversation':'archive','Conversation info':'info','Starred messages':'star',
  'Shared media & files':'media','Disappearing messages':'clock','End-to-end encryption':'lock','Manage storage':'data',
  'Share location':'place','Add to favorites':'star','Remove from favorites':'star','Create backup':'cloud',
  'Restore from file':'archive','New chat':'chats','Message yourself':'chats','Take photo':'video'
 }))
 function actionIcon(node,label){
  const key=typeof label==='string'&&actions.get(label.split(' · ')[0])
  if(!key)return
  const icon=glyph(key,21);icon.classList.add('menu-symbol');node.prepend(icon)
 }
 window.Glass={sheet,photo,enter,actionIcon,back:()=>{if(mobile.matches)spring(document.querySelector('.sidebar'),-28,0,1,1,330,true)}}

 // Resize the current video surface in place. No canvas copies or replacement streams.
 const overlay=$('callOverlay'),videos=overlay.querySelector('.videos')
 const expand=btn('',()=>changeSize(!overlay.classList.contains('wide-share')),'screen-zoom')
 function changeSize(on){
  const box=videos.getBoundingClientRect()
  overlay.classList.toggle('wide-share',on)
  expand.setAttribute('aria-pressed',String(on))
  expand.setAttribute('aria-label',on?'Restore shared screen':'Expand shared screen')
  expand.replaceChildren(glyph(on?'shrink':'expand'))
  flip(videos,box)
 }
 expand.setAttribute('aria-label','Expand shared screen')
 expand.replaceChildren(glyph('expand'));videos.append(expand)
 const updateDisplay=displayControls
 displayControls=function(c){
  const before=overlay.classList.contains('presenting')
  const rect=before!==!!c.remoteScreen?videos.getBoundingClientRect():null
  updateDisplay(c)
  if(!c.remoteScreen&&overlay.classList.contains('wide-share'))changeSize(false)
  if(!before&&c.remoteScreen){
   if(rect?.height)flip(videos,rect)
   else spring(videos,0,18,.93,.93)
  }
 }
 const previousClean=cleanMedia
 cleanMedia=function(c){
  previousClean(c)
  cancel(videos)
  overlay.classList.remove('wide-share')
  expand.setAttribute('aria-pressed','false')
  expand.setAttribute('aria-label','Expand shared screen')
  expand.replaceChildren(glyph('expand'))
 }
})()

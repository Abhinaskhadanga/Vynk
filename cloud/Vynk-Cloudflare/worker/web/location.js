'use strict'
window.VynkLocation=(()=>{
 const liveLabel='📍 Live location · ',pinLabel='📍 Location · '
 const native=navigator.userAgent.includes('VynkLive/1')
 const bridge=value=>native?window.prompt('ConnectChat.live',value):null
 const formats={15:'15 min',60:'1 hour',480:'8 hours'}
 const area=el('div','geo-active'),summary=el('span')
 area.hidden=true
 area.append(summary,btn('Stop sharing',()=>stop(true),'geo-stop'))
 document.body.append(area)
 let current=null,viewer=null,preparing=null
 const ownerOK=s=>user?.id===s.owner&&generation===s.gen&&!AppLock.locked()&&!document.hidden
 const allowed=c=>c&&['direct','group'].includes(c.kind)
 function point(coords){
  const lat=Number(coords.latitude),lon=Number(coords.longitude)
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)throw Error('Invalid location.')
  return {latitude:+lat.toFixed(5),longitude:+lon.toFixed(5),accuracy:Math.max(0,Math.round(Number(coords.accuracy)||0))}
 }
 const locate=()=>new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Error('Location is unavailable in this browser.'))
  navigator.geolocation.getCurrentPosition(p=>{
   try{resolve(point(p.coords))}catch(e){reject(e)}
  },e=>reject(Error(e.code===1?'Location permission denied. Allow it in your browser or app settings.':'Could not find your location. Check GPS and try again.')),{enableHighAccuracy:true,timeout:15000,maximumAge:5000})
 })
 function stopRemote(mid){
  if(!mid)return Promise.resolve()
  return fetch(apiPath('live-location'),{method:'POST',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({mid,action:'stop'})}).then(r=>{if(!r.ok)throw Error('Stop failed')})
 }
 function stop(notify=false){
  const s=current
  if(!s)return
  current=null;area.hidden=true;clearTimeout(s.timer);clearTimeout(s.limit)
  if(s.background)bridge("stop")
  if(!s.mid)return
  stopRemote(s.mid).then(()=>{if(notify)toast('Live location stopped')},()=>toast('Updates stopped. Last point expires within 60 seconds of the last upload.'))
 }
 async function refresh(s){
  if(current!==s)return
  if(!ownerOK(s)||Date.now()>=s.end)return stop()
  try{
   const fix=await locate()
   if(current!==s||!ownerOK(s))return
   const payload=await CCrypto.seal(JSON.stringify(fix),s.keys,s.cid+':location')
   if(current!==s||!ownerOK(s))return
   await rawAPI('live-location',{action:'update',mid:s.mid,point:payload})
   if(current===s)s.timer=setTimeout(()=>refresh(s),12000)
  }catch(e){if(current===s){stop();toast('Sharing stopped. '+e.message)}}
 }
 function choose(c){
  const d=openDialog('Share location'),panel=el('section','geo-panel')
  const s={owner:user.id,gen:generation,cid:c.id,title:c.other?.name||c.title}
  const background=el('input')
  background.type='checkbox'
  const status=el('p','geo-status')
  status.setAttribute('role','status')
  const valid=()=>panel.isConnected&&$('dialog').open&&active===s.cid&&ownerOK(s)&&preparing===s
  async function send(minutes){
   if(!panel.isConnected||!ownerOK(s)||s.cid!==active)return
   if(minutes&&current){status.textContent='Stop your active share first.';return}
   preparing=s
   const controls=panel.querySelectorAll('button')
   controls.forEach(b=>b.disabled=true)
   status.textContent='Finding your location…'
   try{
    const persist=minutes&&native&&background.checked
    if(persist&&bridge('ready')!=='ok')throw Error('Allow Vynk notifications for the Stop button, then tap a duration again.')
    const fix=await locate()
    if(!valid())return
    if(!minutes){
     const text=pinLabel+fix.latitude+', '+fix.longitude
     const body=await sealText(s.cid,text)
     if(!valid())return
     await rawAPI('message',{cid:s.cid,body})
    }else{
     const keys=await rawAPI('keys?cid='+encodeURIComponent(s.cid)+'&complete=1')
     if(!valid())return
     if(!keys.length||keys.length>250)throw Error('Cannot share with this chat.')
     const members=[...new Set(keys.map(k=>k.uid))]
     const before=c.people.map(p=>p.id).sort()
     if(JSON.stringify(before)!==JSON.stringify(members.sort()))throw Error('The chat changed. Reopen it to share.')
     const label=await sealText(s.cid,liveLabel+formats[minutes])
     const key=persist?crypto.getRandomValues(new Uint8Array(32)):undefined
     const payload=await CCrypto.seal(JSON.stringify(fix),keys,s.cid+':location',key)
     if(!valid()||current)return
     s.keys=keys;current=s
     const started=await rawAPI('live-location',{action:'start',cid:s.cid,minutes,point:payload,label,members})
     if(current!==s||!valid()){
      if(current===s)current=null
      await stopRemote(started.id);return
     }
     s.mid=started.id;s.end=Date.now()+started.until-started.now
     s.limit=setTimeout(()=>stop(true),started.until-started.now)
     summary.textContent='Live · '+s.title+' · until '+time(s.end)
     if(persist){
      const result=bridge(JSON.stringify({mid:s.mid,cid:s.cid,remaining:started.until-started.now,key:btoa(String.fromCharCode(...key)),envelope:payload}))
      key.fill(0)
      if(result!=='ok'){stop();throw Error('Could not start background sharing. Check location and notification permissions.')}
      s.background=true
     }else s.timer=setTimeout(()=>refresh(s),12000)
     area.hidden=false
    }
    if(panel.isConnected)closeDialog()
    await sync()
   }catch(e){
    if(current===s&&!s.mid)current=null
    status.textContent=e.message
   }finally{
    if(preparing===s)preparing=null
    controls.forEach(b=>b.disabled=false)
   }
  }
  panel.append(el('strong','',s.title),el('p','','Only share with people you trust. Everyone in this chat can see the location and may save it.'),
   btn('Send current location',()=>send(0),'primary'),el('small','','One fixed pin stays in the chat like a message.'),
   el('h3','','Share live location'),el('p','','By default, updates stop when you leave Vynk or lock the phone. Locations expire after 60 seconds without updates.'))
  if(current)panel.append(btn('Stop sharing with '+current.title,()=>{stop(true);choose(c)},'geo-stop'))
  else{
   if(native){
    const opt=el('label','geo-background')
    opt.append(background,el('span','','Keep sharing when locked or closed'))
    panel.append(opt,el('small','','Wait for the Vynk notification before leaving. Use it to stop sharing. Brief network failures are retried. Force stop ends updates.'))
   }
   const choices=el('div','geo-choices')
   for(const minutes of [15,60,480])choices.append(btn(formats[minutes],()=>send(minutes),'geo-duration'))
   panel.append(choices)
  }
  panel.append(status,el('small','','Opening a map sends the displayed coordinates to OpenStreetMap.'))
  d.append(panel)
 }
 // Counts only distinct, decrypted server updates observed in the open map.
 function beginCheck(start,baseline){
  let latest=baseline,last=start,count=0,gap=0
  return (now,stamp)=>{
   if(stamp>latest&&stamp<=now&&stamp>start){
    gap=Math.max(gap,stamp-last);last=latest=stamp;count++
   }
   const seconds=Math.ceil(Math.max(0,120000-(now-start))/1000)
   const longest=Math.ceil(Math.max(gap,now-last)/1000)
   return {seconds,count,longest,steady:!seconds&&count>=6&&longest<=35}
  }
 }
 function finishView(){
  if(!viewer)return
  clearInterval(viewer.poll);clearTimeout(viewer.expire)
  viewer.panel.remove();viewer=null
 }
 function view(m,fix){
  finishView()
  const d=openDialog(fix?'Location':'Live location'),panel=el('section','geo-panel')
  const v={owner:user.id,gen:generation,panel};viewer=v
  const frame=el('iframe','geo-map'),state=el('div','geo-status'),position=el('p','geo-coordinates')
  frame.title='OpenStreetMap location';frame.referrerPolicy='no-referrer'
  frame.setAttribute('sandbox','allow-scripts allow-same-origin')
  frame.hidden=true;state.setAttribute('role','status')
  panel.append(state,frame,position,el('small','','Map © OpenStreetMap contributors · Coordinates remain available if map tiles cannot load.'))
  d.append(panel)
  const valid=()=>viewer===v&&panel.isConnected&&$('dialog').open&&ownerOK(v)
  function ended(text){
   if(!valid())return
   clearInterval(v.poll);clearTimeout(v.expire)
   frame.remove();position.textContent='';state.textContent=text
   v.stop?.remove();v.ended=true
   if(v.check||v.waiting)v.report.textContent='Check interrupted. '+v.count+' new updates received.'
   v.test?.remove()
  }
  function paint(p){
   const lat=p.latitude,lon=p.longitude
   position.textContent=lat+', '+lon+(p.accuracy?' · ±'+p.accuracy+' m':'')
   if(v.lat===lat&&v.lon===lon)return
   v.lat=lat;v.lon=lon
   const box=[Math.max(-180,lon-.006),Math.max(-85,lat-.004),Math.min(180,lon+.006),Math.min(85,lat+.004)]
   if(Math.abs(lat)>85){frame.hidden=true;return}
   frame.src='https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({bbox:box.join(','),layer:'mapnik',marker:lat+','+lon})
   frame.hidden=false
  }
  async function read(){
   if(!valid()){if(viewer===v)finishView();return}
   if(v.pending||v.ended)return
   v.pending=true
   const requestStart=performance.now()
   try{
    const x=await rawAPI('live-location?mid='+m.id)
    if(!valid()||v.ended)return
    const value=await CCrypto.open(x.point,ccIdentity,m.cid+':location')
    if(!valid()||v.ended)return
    let p
    try{p=point(JSON.parse(value))}catch{return ended('This location is unavailable on this device.')}
    const left=Math.min(x.until-x.now,60000-(x.now-x.updated))-(performance.now()-requestStart)
    if(left<=0)return ended('Live location ended.')
    paint(p)
    if(v.test){
     v.test.disabled=false
     if(v.waiting){
      v.waiting=false;v.check=beginCheck(x.now,x.updated)
     }
     if(v.check){
      const r=v.check(x.now,x.updated)
      v.count=r.count
      const summary=r.count+' new updates · Longest gap '+r.longest+'s'
      v.report.textContent=(r.seconds?r.seconds+'s left · ':r.steady?'Steady updates · ':'Updates were irregular · ')+summary
      if(!r.seconds){v.check=null;v.test.textContent='Run again'}
     }
    }
    state.textContent= 'Updated '+new Date(x.updated).toLocaleTimeString()+' · Ends ' +time(x.until)
    clearTimeout(v.expire);v.expire=setTimeout(()=>ended('Live location ended.'),left)
   }catch(e){
    if([403,404,410].includes(e.status))ended('Live location ended or unavailable.')
    else if(valid()){frame.hidden=true;position.textContent='';v.lat=null;state.textContent='Unable to refresh. Retrying…'}
   }finally{v.pending=false}
  }
  if(fix){state.textContent='Shared by '+m.senderName;paint(fix);return}
  if(m.sender===user.id){
   v.stop=btn('Stop sharing',async()=>{
    if(current?.mid===m.id)stop(true)
    else try{await stopRemote(m.id)}catch{state.textContent='Could not confirm stop. Try again.';return}
    ended('Live location ended.')
   },'geo-stop')
   panel.append(v.stop)
  }else{
   v.report=el('small','geo-report','Keep this map open to measure incoming updates. The check does not verify the other phone’s lock state.')
   v.report.setAttribute('role','status')
   v.test=btn('Check updates for 2 minutes',()=>{
    if(v.check||v.waiting){
     v.check=null;v.waiting=false;v.report.textContent='Check cancelled.';v.test.textContent='Check updates for 2 minutes';return
    }
    v.waiting=true;v.count=0;v.report.textContent='Waiting for a starting reading…'
    v.test.textContent='Cancel check';read()
   },'geo-duration')
   v.test.disabled=true
   panel.append(v.test,v.report)
  }
  state.textContent='Checking location…'
  v.poll=setInterval(read,5000);read()
 }
 function card(b,m){
  if(!m.encrypted||m.deleted||m.local||typeof m.body!=='string')return false
  let fix=null
  if(m.body.startsWith(pinLabel)){
   const values=m.body.slice(pinLabel.length).split(', ')
   if(values.length!==2||!values.every(x=>/^-?\d+(?:\.\d+)?$/.test(x)))return false
   try{fix=point({latitude:values[0],longitude:values[1]})}catch{return false}
  }else if(!Object.values(formats).some(x=>m.body===liveLabel+x))return false
  const item=btn('',()=>view(m,fix),'geo-card')
  item.append(el('strong','',fix?'📍 Location':m.body),el('span','',fix?'View map':'View live map'),el('small','','Opens with OpenStreetMap'))
  b.append(item);return true
 }
 const file=$('attach').onclick
 $('attach').onclick=()=>{
  const c=chat()
  if(!allowed(c))return file()
  const d=openDialog('Attach')
  d.append(btn('Photo, video or file',()=>{closeDialog();file()}),btn('Camera & stickers',selfieStudio),btn('Text stickers',textStudio),btn('Location',()=>choose(c)))
 }
 const menu=$('chatMenu').onclick
 $('chatMenu').onclick=()=>{menu();const c=chat();if(c?.kind==='group')$('dialogContent').append(btn('My group tag',groupTag),btn('Create event',createEvent));if(c)$('dialogContent').append(btn('Manage storage',manageStorage));if(allowed(c))$('dialogContent').append(btn('Share location',()=>choose(c)))}
 $('dialog').addEventListener('close',()=>{if(!$('dialog').open){preparing=null;finishView()}})
 function leave(){if((viewer?.panel.isConnected||preparing)&&$('dialog').open)closeDialog();preparing=null;finishView();if(!current?.background)stop()}
 window.addEventListener('pagehide',leave)
 window.addEventListener('offline',leave)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
 function reconcile(){
  if(!user||document.hidden||AppLock.locked()||current&&!current.background)return
  const id=bridge('status')
  if(id===null)return
  if(!id){
   if(current?.background){clearTimeout(current.limit);current=null;area.hidden=true;toast('Background location sharing ended')}
   return
  }
  if(!current){
   current={mid:Number(id),background:true,title:'this chat'}
   summary.textContent='Live location · Background sharing'
   area.hidden=false
  }
 }
 if(native)setInterval(reconcile,3000)
 return {card,leave,sharing:()=>!!current,stop(){leave();if(current?.background)stop()}}
})()

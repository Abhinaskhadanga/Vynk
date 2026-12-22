'use strict'
const photoCache=new Map()
function photoURL(key){return apiPath('photo/'+key)}
function resetPhotos(){
 for(const item of photoCache.values())item.then(url=>URL.revokeObjectURL(url)).catch(()=>{})
 photoCache.clear()
}
function paintPhoto(node,key){
 if(!key)return
 if(!photoCache.has(key)){
  if(photoCache.size>=80){
   const first=photoCache.keys().next().value
   photoCache.get(first).then(url=>URL.revokeObjectURL(url)).catch(()=>{})
   photoCache.delete(first)
  }
  const request=fetch(photoURL(key)).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(blob=>{window.VFast?.photo(key,blob);return URL.createObjectURL(blob)})
  photoCache.set(key,request)
 }
 const pendingPhoto=photoCache.get(key)
 pendingPhoto.then(url=>{
  if(node.dataset.photo!==key||!node.isConnected)return
  const img=el('img','contact-photo');img.alt='';img.src=url
  node.replaceChildren(img)
 }).catch(()=>{if(photoCache.get(key)===pendingPhoto)photoCache.delete(key)})
}
async function compressPhoto(file,avatar){
 if(file.size>25*1024*1024)throw Error('Choose an image under 25 MB.')
 if(!file.type.startsWith('image/')||file.type.includes('svg'))throw Error('Choose a photo such as JPG, PNG or WebP.')
 const image=new Image(),url=URL.createObjectURL(file)
 try{
  image.src=url
  try{await image.decode()}catch{throw Error('Cannot open this image. Try a JPG or PNG photo.')}
  const w=image.naturalWidth,h=image.naturalHeight
  const width=avatar?Math.min(w,h):w,height=avatar?width:h
  const scale=Math.min(1,(avatar?640:1600)/Math.max(width,height))
  const canvas=el('canvas')
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,(w-width)/2,(h-height)/2,width,height,0,0,canvas.width,canvas.height)
  for(const quality of [.86,.72,.55]){
   const src=canvas.toDataURL('image/jpeg',quality)
   if(src.startsWith('data:image/jpeg;base64,')&&src.length<2800000)return src
  }
  throw Error('This photo is too large. Try a smaller one.')
 }finally{URL.revokeObjectURL(url)}
}
let disposeStory
function stopStory(){const cleanup=disposeStory;disposeStory=null;cleanup?.()}
document.getElementById('dialog').addEventListener('close',()=>{if(!$('dialog').open)stopStory()})
function watchStatusMedia(video,src){
 video.controls=true;video.playsInline=true;video.preload='metadata'
 video.src=src
 return ()=>{video.pause();video.removeAttribute('src');video.load();if(src.startsWith('blob:'))URL.revokeObjectURL(src)}
}
function uploadStatusVideo(file,caption,progress){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest()
  xhr.open('POST',apiPath('status/video'))
  xhr.setRequestHeader('Content-Type',file.type)
  xhr.setRequestHeader('X-Caption',encodeURIComponent(caption))
  xhr.responseType='json'
  xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.round(e.loaded*100/e.total))}
  xhr.timeout=180000
  xhr.onload=()=>xhr.status===200&&xhr.response?.id?resolve():reject(Object.assign(Error(xhr.response?.error||'Upload failed. Please retry.'),{status:xhr.status}))
  xhr.onerror=xhr.ontimeout=()=>reject(Error('Upload interrupted.'))
  xhr.send(file)
 })
}
function editPhoto(avatar){
 if(!avatar)return composeStatus()
 const d=openDialog('Edit profile'),picker=el('input'),preview=el('img','photo-preview')
 const panel=el('div','photo-editor dp-editor'),controls=el('div','photo-controls')
 const error=el('div','photo-error'),name=el('input'),about=el('input')
 let photo
 const choose=btn('Add photo',()=>picker.click(),'photo-pick')
 const remove=btn('Remove photo',()=>{photo=null;show('');error.textContent=''},'photo-remove')
 const save=btn('Save changes',async()=>{
  if(!name.value.trim()){error.textContent='Enter your display name.';name.focus();return}
  busy(true);save.textContent='Saving…'
  try{
   await api('profile',{name:name.value,about:about.value,photo})
   if(save.isConnected)closeDialog()
   await sync();toast('Profile saved')
  }catch(e){error.textContent=e.message}
  finally{busy(false);save.textContent='Save changes'}
 },'primary')
 function show(src){
  preview.hidden=remove.hidden=!src
  if(src)preview.src=src;else preview.removeAttribute('src')
  choose.textContent=src?'Change photo':'Add photo'
 }
 function busy(on){save.disabled=choose.disabled=remove.disabled=on}
 picker.type='file';picker.accept='image/*';picker.hidden=true;picker.id='photoPicker'
 preview.alt='Profile photo preview';error.setAttribute('role','alert')
 picker.onchange=async()=>{
  const file=picker.files[0];picker.value=''
  if(!file)return
  busy(true);error.textContent='Preparing photo…'
  try{const src=await compressPhoto(file,true);photo=src.split(',')[1];show(src);error.textContent=''}
  catch(e){error.textContent=e.message}finally{busy(false)}
 }
 show(user.photo?photoURL(user.photo):'')
 controls.append(choose,remove);panel.append(preview,picker,controls)
 name.value=user.name;name.maxLength=60;name.placeholder='Display name';name.setAttribute('aria-label','Display name')
 about.value=user.about||'';about.placeholder='About';about.maxLength=140;about.setAttribute('aria-label','About')
 d.append(panel,el('p','','@'+user.handle+' · Your photo is visible to people in your conversations.'),name,about,error,save)
}
const clipRate=24000
function wavClip(samples){
 const data=new ArrayBuffer(44+2*samples.length),v=new DataView(data)
 const tag=(i,t)=>[...t].forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)))
 const word=(i,n)=>v.setUint16(i,n,true),long=(i,n)=>v.setUint32(i,n,true)
 tag(0,'RIFF');long(4,data.byteLength-8);tag(8,'WAVE');tag(12,'fmt ');long(16,16)
 word(20,1);word(22,1);long(24,clipRate);long(28,clipRate*2);word(32,2);word(34,16)
 tag(36,'data');long(40,data.byteLength-44)
 for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,samples[i]))*32767,true)
 return new Blob([data],{type:'audio/wav'})
}
function originalTrack(){
 const samples=new Float32Array(clipRate*15),step=15/32
 const melody=[64,67,71,74,72,71,67,64,62,66,69,74,76,74,69,66,60,64,67,71,72,76,74,67,59,62,66,69,71,69,66,62]
 function tone(note,start,length,volume){
  const freq=2*Math.PI*440*2**((note-69)/12)
  for(let j=0;j<length*clipRate&&start+j<samples.length;j++){
   const t=j/clipRate
   samples[start+j]+=volume*Math.min(1,t*55)*Math.exp(-3*t/length)*(1-t/length)*(Math.sin(freq*t)+.16*Math.sin(freq*2*t))
  }
 }
 melody.forEach((n,i)=>{
  const start=Math.round(i*step*clipRate)
  tone(n,start,1.3,.25)
  if(i%4===0)tone([40,38,36,35][Math.floor(i/8)],start,2,.25)
 })
 return wavClip(samples)
}
async function postMusic(entry,progress){
 let media=entry.file
 if(!entry.video){
  const encoded=await compressPhoto(media,false)
  media=new Blob([Uint8Array.from(atob(encoded.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/jpeg'})
 }
 const data=new FormData()
 data.append('media',media,entry.video?'status.video':'status.jpg')
 data.append('clip',entry.track.blob,'clip.wav')
 data.append('caption',entry.caption)
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest()
  xhr.open('POST',apiPath('status/music'))
  xhr.setRequestHeader('X-Status-Media','1');xhr.responseType='json';xhr.timeout=180000
  xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.round(100*e.loaded/e.total))}
  xhr.onload=()=>xhr.status===200&&xhr.response?.id?resolve():reject(Error(xhr.response?.error||'Could not post this update.'))
  xhr.onerror=xhr.ontimeout=()=>reject(Error('Upload interrupted.'))
  xhr.send(data)
 })
}
function renderTune(track){
 const notes=track.score.split(' '),step=60/track.bpm
 const samples=new Float32Array(clipRate*36)
 const scale=[0,2,4,5,7,9,11]
 const bell=track.tag.includes('Bells'),pluck=/Guitar|Plucked/.test(track.tag)
 function strike(start,n,vol,length){
  const f=2*Math.PI*440*2**((n-69)/12),at=Math.floor(start*clipRate)
  for(let j=0;j<length*clipRate&&at+j<samples.length;j++){
   const t=j/clipRate,x=f*t
   const v=track.tag.includes('Flute')?Math.sin(x+.12*Math.sin(t*32))+.1*Math.sin(2*x):Math.sin(x)+.24*Math.sin(2.002*x)+.12*Math.sin((bell?3.97:3)*x)+.08*Math.sin(.997*x)
   samples[at+j]+=v*vol*Math.min(1,t*130)*Math.exp(-4*t/length)*(1-t/length)
  }
 }
 for(let i=0;i*step<36;i++){
  const key=notes[i%notes.length]
  if(track.tag.includes('Original')){
   const beat=track.tag.includes('Dance')||track.tag.includes('Party')
   const drum=(at,freq,level)=>{
    for(let j=0;j<clipRate*.24&&at+j<samples.length;j++){
     const t=j/clipRate,x=2*Math.PI*freq*(t+.007*(1-Math.exp(-80*t)))
     samples[at+j]+=level*Math.min(1,t*800)*Math.exp(-23*t)*(Math.sin(x)+.2*Math.sin(x*2.7))
    }
   }
   if(i%4===0||beat&&i%8===3)drum(Math.round(i*step*clipRate),88,.21)
   if(i%4===2||beat&&i%8===7)drum(Math.round(i*step*clipRate),245,.12)
  }
  if(key==='-')continue
  const k=parseInt(key,16)-1,n=48+scale[k%7]+Math.floor(k/7)*12
  strike(i*step,n,.32,pluck?1.1:1.85)
  strike((i+.75)*step,n,.045,1.1)
  if(i%4===0){
   strike(i*step,n-24,.17,step*5)
   strike((i+1.5)*step,n-17,.085,step*3)
  }
 }
 return {length:samples.length,duration:36,numberOfChannels:1,getChannelData:()=>samples}
}
function songAnchor(song){
 const a=el('a','song-link','♫ '+song.name)
 a.href='https://music.apple.com/in/song/'+song.song
 a.target='_blank';a.rel='noopener noreferrer'
 a.title='Listen on Apple Music'
 return a
}
function statusCaption(entry){
 const track=entry.track?.credit
 if(!track)return entry.caption
 const body=[entry.caption.trim(),'♫ '+track.name+' — '+track.by+' (edited clip)','https://commons.wikimedia.org/wiki/File:'+track.source,'Status shared under CC BY-SA '+track.license+' · https://creativecommons.org/licenses/by-sa/'+track.license+'/'].filter(Boolean).join('\n')
 if(body.length>700)throw Error('Shorten your caption by '+(body.length-700)+' characters to fit the music credit.')
 return body
}
function soundtrackPanel(root,item,media,lock,error){
 const file=el('input'),title=el('strong'),controls=el('div','track-actions'),listen=el('audio','clip-preview')
 const choose=btn('Choose audio',()=>file.click(),'track-choice')
 const builtIn=btn('♫  Daybreak',()=>attach({name:'Daybreak',blob:originalTrack()}),'track-choice')
 const remove=btn('Remove music',()=>attach(null),'track-remove')
 const note=el('small'),trim=el('input'),offset=el('small')
 file.type='file';file.accept='audio/*';file.hidden=true
 trim.type='range';trim.min='0';trim.step='0.5';trim.setAttribute('aria-label','Music start time')
 listen.controls=true;listen.preload='metadata'
 let url=null,released=false
 function cleanup(){listen.pause();listen.removeAttribute('src');listen.load();if(url)URL.revokeObjectURL(url);url=null}
 function attach(track){
  if(released)return
  closeFinder();cleanup();item.track=track;error.textContent=''
  title.textContent=track?'♫  '+track.name:'Add music'
  remove.hidden=listen.hidden=!track
  trim.hidden=offset.hidden=!track?.source
  if(track?.source){
   trim.max=Math.max(0,track.source.duration-1)
   trim.value=track.start
   offset.textContent='Start at '+track.start+'s · '+Number(((track.blob.size-44)/48000).toFixed(1))+'s clip'
  }
  if(track){url=URL.createObjectURL(track.blob);listen.src=url}
  if(item.video)media.muted=!!track
  note.textContent=track?(item.video?'Music replaces video sound and loops until the end.':'This photo plays for up to 15 seconds.'):'Try Daybreak or choose audio you have permission to share.'
  if(track?.credit)note.textContent+=' This status will be shared under CC BY-SA '+track.credit.license+'.'
 }
 function cut(source,name,start,credit=null){
  const first=Math.round(start*clipRate),length=Math.min(source.length-first,clipRate*(item.video?30:15))
  const audio=new Float32Array(length)
  for(let c=0;c<source.numberOfChannels;c++){
   const data=source.getChannelData(c)
   for(let j=0;j<length;j++)audio[j]+=data[first+j]/source.numberOfChannels
  }
  attach({source,start,name,credit,blob:wavClip(audio)})
 }
 trim.oninput=()=>{offset.textContent='Start at '+trim.value+'s'}
 trim.onchange=()=>cut(item.track.source,item.track.name,Number(trim.value),item.track.credit)
 file.onchange=async()=>{
  const selected=file.files[0];file.value=''
  if(!selected||released)return
  if(!selected.size||selected.size>12*1024*1024){error.textContent='Choose an audio file up to 12 MB.';return}
  lock(true);error.textContent='Preparing music…'
  try{
   const ctx=new OfflineAudioContext(1,1,clipRate)
   const source=await ctx.decodeAudioData(await selected.arrayBuffer())
   if(source.duration<.3||source.duration>300)throw Error('length')
   if(!released)cut(source,selected.name,0)
  }catch(e){error.textContent=e.message==='length'?'Choose audio between 0.3 seconds and 5 minutes.':'Could not open the audio. Try MP3 or WAV.'}
  finally{lock(false)}
 }
 const finder=el('section','music-finder'),bar=el('div','song-bar'),query=el('input')
 const results=el('div','song-list'),hint=el('small'),deck=el('div','song-deck'),player=el('audio')
 const online=btn('Search music',()=>{if(finder.hidden){finder.hidden=false;search(false);query.focus()}else closeFinder()},'track-choice online-song')
 let version=0,candidate=null,sampleURL=null,activeRequest
 function clearSong(){
  activeRequest?.abort();activeRequest=null;player.pause();player.removeAttribute('src');player.load()
  if(sampleURL)URL.revokeObjectURL(sampleURL)
  sampleURL=candidate=null;deck.hidden=true
 }
 function closeFinder(){version++;clearSong();finder.hidden=true}
 const selectedTitle=el('strong')
 const use=btn('Add song',()=>{
  if(!candidate)return
  const {source,name,credit}=candidate
  if(credit&&!agreement.checked){hint.textContent='Confirm the sharing terms first.';return}
  closeFinder();cut(source,name,0,credit)
  title.scrollIntoView({block:'nearest'})
 },'track-choice online-song')
 player.controls=true
 player.onplay=()=>{listen.pause();if(item.video)media.pause()}
 listen.onplay=()=>player.pause()
 const terms=el('label','share-terms'),agreement=el('input'),explain=el('span')
 agreement.type='checkbox'
 terms.append(agreement,explain)
 deck.append(selectedTitle,player,terms,use)
 async function previewSong(track){
  clearSong();listen.pause();if(item.video)media.pause()
  const controller=activeRequest=new AbortController()
  hint.textContent='Preparing preview…'
  const timeout=setTimeout(()=>controller.abort(),20000)
  try{
   let source
   if(track.id||track.file){
    const r=await fetch(track.file?'/'+track.file:apiPath('music/audio?id='+track.id),{signal:controller.signal})
    if(!r.ok)throw Error()
    const data=await r.arrayBuffer()
    if(data.byteLength>12582912)throw Error()
    source=await new OfflineAudioContext(1,1,clipRate).decodeAudioData(data)
    if(source.duration<.3||source.duration>300)throw Error()
   }else source=renderTune(track)
   if(released||controller!==activeRequest||finder.hidden)return
   const mix=new Float32Array(Math.min(source.length,clipRate*15))
   for(let i=0;i<source.numberOfChannels;i++){
    const ch=source.getChannelData(i)
    for(let j=0;j<mix.length;j++)mix[j]+=ch[j]/source.numberOfChannels
   }
   sampleURL=URL.createObjectURL(wavClip(mix));player.src=sampleURL
   selectedTitle.textContent=track.name
   const credit=track.license?track:null
   agreement.checked=false;terms.hidden=!credit
   explain.textContent=credit?'I have the rights to share this status under CC BY-SA '+credit.license+'. Others may reuse it, including commercially, with credit and the same license. Music credit will be included.':''
   candidate={source,name:track.name,credit}
   deck.hidden=false;hint.textContent='Add the song to adjust its start time.'
   deck.scrollIntoView({block:'nearest'});player.play().catch(()=>{})
  }catch{if(controller===activeRequest&&!finder.hidden)hint.textContent='Preview unavailable. Try another recording under five minutes.'}
  finally{clearTimeout(timeout)}
 }
 function showSongs(tracks){
  for(const track of tracks){
   const row=el('div','song-row'),meta=el('div')
   meta.append(el('strong','',track.name),el('small','',track.tag))
   const preview=btn('Preview',()=>previewSong(track),'track-choice')
   preview.setAttribute('aria-label','Preview '+track.name)
   row.append(meta,preview);results.append(row)
  }
 }
 const chips=el('div','song-chips')
 for(const label of ['Bollywood','Hindi','Odia']){
  chips.append(btn(label,()=>{query.value=label;search(true)},'track-choice'))
 }
 const guide='Preview a song, then add it to play inside your status.'
 async function search(external){
  const token=++version,q=encodeURIComponent(query.value.trim())
  clearSong();results.replaceChildren();hint.textContent='Searching…'
  try{
   const local=await api('music/search?q='+q)
   if(token!==version)return
   showSongs(local.tracks)
   results.scrollTop=0
   let offline=false
   if(external&&q&&!['hindi','odia','bollywood'].includes(q.toLowerCase())){
    hint.textContent='Searching Commons…'
    try{
     const extra=await api('music/commons?q='+q)
     if(token===version)showSongs(extra.tracks)
    }catch{offline=true}
   }
   if(token!==version||candidate||activeRequest)return
   hint.textContent=(offline?'Commons unavailable. ':'')+(results.childElementCount?guide:'No playable match. Choose audio to use a recording you have permission to share.')
  }catch{if(token===version)hint.textContent='Search unavailable. Try again or choose audio.'}
 }
 query.type='search';query.maxLength=80;query.placeholder='Song or artist'
 query.setAttribute('aria-label','Song search')
 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search(true)}}
 hint.setAttribute('role','status')
 bar.append(query,btn('Search',()=>search(true),'track-choice'))
 finder.hidden=deck.hidden=true
 finder.append(bar,chips,el('small','','Typed searches also check Wikimedia Commons for CC0 audio.'),hint,deck,results,btn('Close search',closeFinder,'track-choice'))
 if(hosted)controls.append(online)
 controls.append(choose,builtIn,remove)
 root.replaceChildren(title,controls,finder,file,trim,offset,listen,note)
 attach(item.track||null)
 return ()=>{released=true;closeFinder();cleanup();if(item.track)item.track.source=null}
}
function composeStatus(){
 const d=openDialog('Create status'),queue=[],panel=el('div','photo-editor status-editor')
 const picker=el('input'),preview=el('div','media-stage'),strip=el('div','media-strip'),tools=el('div','photo-controls')
 const caption=el('textarea'),error=el('div','photo-error'),progress=el('div','batch-progress')
 const add=btn('Add photos & videos',()=>picker.click(),'photo-pick video-pick')
 const remove=btn('Remove',()=>{queue.splice(index,1);index=Math.max(0,Math.min(index,queue.length-1));render()},'photo-remove')
 const save=btn('Post status',post,'primary')
 const music=el('div','soundtrack')
 const owner=user.id
 let index=0,busy=false,closed=false,release=null
 disposeStory=()=>{closed=true;release?.()}
 picker.type='file';picker.multiple=true;picker.accept='image/*,video/mp4,video/webm';picker.hidden=true
 caption.maxLength=700;caption.setAttribute('aria-label','Status text or caption')
 caption.oninput=()=>{if(queue[index])queue[index].caption=caption.value}
 error.setAttribute('role','alert');progress.setAttribute('aria-live','polite')
 tools.append(add,remove);panel.append(picker,preview,strip,tools)
 d.append(panel,music,el('p','','Up to 10 items. Photos up to 25 MB each, MP4 or WebM videos up to 16 MB each. Each status lasts 24 hours.'),caption,progress,error,save)
 function render(){
  release?.();release=null;preview.replaceChildren();strip.replaceChildren()
  const current=queue[index]
  music.hidden=preview.hidden=strip.hidden=remove.hidden=!current
  add.hidden=queue.length>=10
  add.textContent=current?'Add more':'Add photos & videos'
  caption.placeholder=current?'Caption for item '+(index+1)+' (optional)':'Write an update or add a caption…'
  caption.value=current?.caption||''
  save.textContent=queue.length>1?'Post '+queue.length+' updates':'Post status'
  error.textContent=''
  if(!current)return
  const url=URL.createObjectURL(current.file)
  const media=el(current.video?'video':'img',current.video?'story-video':'photo-preview')
  media.setAttribute('aria-label','Preview '+(index+1)+' of '+queue.length)
  if(current.video)release=watchStatusMedia(media,url)
  else{media.src=url;release=()=>URL.revokeObjectURL(url)}
  media.onerror=()=>{if(media.isConnected)error.textContent='Preview unavailable. Try another file.'}
  preview.append(media)
  const stopPreview=release,stopMusic=soundtrackPanel(music,current,media,lock,error)
  release=()=>{stopMusic();stopPreview()}
  queue.forEach((entry,i)=>{
   const button=btn((entry.video?'▶ ':'')+(i+1),()=>{if(!busy){index=i;render()}},'media-index')
   button.setAttribute('aria-pressed',String(i===index))
   button.setAttribute('aria-label',(entry.video?'Video ':'Photo ')+(i+1))
   button.title=entry.file.name;strip.append(button)
  })
  strip.children[index].scrollIntoView({block:'nearest',inline:'nearest'})
 }
 picker.onchange=()=>{
  const files=Array.from(picker.files);picker.value=''
  if(!files.length||busy)return
  if(files.length+queue.length>10){error.textContent='Choose up to '+(10-queue.length)+' more items.';return}
  const entries=[]
  for(const file of files){
   const video=['video/mp4','video/webm'].includes(file.type)
   if(!video&&(!file.type.startsWith('image/')||file.type.includes('svg'))){error.textContent='Choose photos, MP4 or WebM videos.';return}
   if(!file.size||file.size>(video?16:25)*1024*1024){error.textContent=file.name+' is empty or too large.';return}
   entries.push({file,video,caption:''})
  }
  if(!queue.length)entries[0].caption=caption.value
  index=queue.length;queue.push(...entries);render()
 }
 function lock(on){
  busy=on;save.disabled=caption.disabled=add.disabled=remove.disabled=on
  for(const button of strip.children)button.disabled=on
  for(const node of music.querySelectorAll('button,input'))node.disabled=on
 }
 async function post(){
  if(busy)return
  const total=queue.length
  if(!total&&!caption.value.trim()){error.textContent='Write an update or add a photo or video.';return}
  lock(true);error.textContent='';preview.querySelector('video')?.pause();music.querySelectorAll('audio').forEach(a=>a.pause())
  try{
   if(!total)await api('status',{body:caption.value})
   while(queue.length){
    if(closed||user?.id!==owner)return
    const entry={...queue[0],caption:statusCaption(queue[0])},label='Posting '+(total-queue.length+1)+' of '+total
    progress.textContent=label
    if(entry.track)await postMusic(entry,n=>{progress.textContent=label+' · '+n+'%'})
    else if(entry.video)await uploadStatusVideo(entry.file,entry.caption,n=>{progress.textContent=label+' · '+n+'%'})
    else{
     const src=await compressPhoto(entry.file,false)
     if(closed||user?.id!==owner)return
     await api('status',{body:entry.caption,photo:src.split(',')[1]})
    }
    queue.shift()
   }
   if(!closed)closeDialog()
   await sync();toast(total>1?total+' updates posted':'Status posted')
  }catch(e){
   if(closed)return
   if(total){index=0;render()}
   progress.textContent=total&&total>queue.length?(total-queue.length)+' posted. Only unsent items remain.':''
   error.textContent=e.message||'Upload failed. Try again.'
  }finally{lock(false)}
 }
 render()
}
function statusActions(s,d,warning){
 const form=el('form','status-actions'),input=el('input'),send=el('button','send-status','Send')
 let liked=!!s.liked
 const like=btn('',async()=>{
  like.disabled=true;warning.textContent=''
  try{
   const result=await api('status/like',{id:s.id,liked:!liked})
   liked=result.liked;s.liked=liked
   const item=statuses.find(x=>x.id===s.id)
   if(item)item.liked=liked
   paint()
  }catch(e){warning.textContent=e.message}finally{like.disabled=false}
 },'status-heart')
 function paint(){
  like.textContent=liked?'♥':'♡'
  like.title=liked?'Unlike status':'Like status'
  like.setAttribute('aria-label',like.title);like.setAttribute('aria-pressed',String(liked))
 }
 paint()
 input.placeholder='Reply privately…';input.maxLength=2000;input.setAttribute('aria-label','Private reply')
 send.type='submit'
 form.append(like,input,send)
 d.append(form,el('small','status-time','Only the author sees your like. Replies go to your private chat.'))
 form.onsubmit=async event=>{
  event.preventDefault()
  const text=input.value.trim()
  if(send.disabled||!text)return
  send.disabled=input.disabled=true;warning.textContent=''
  try{
   const {id:cid}=await api('chat',{people:[s.uid]})
   const context=s.body?Array.from(s.body.replace(/\s+/g,' ')).slice(0,90).join(''):s.video?'Video':'Photo'
   await api('message',{cid,statusId:s.id,body:'↪ Status · '+context+'\n'+text})
   input.value=''
   if(form.isConnected)closeDialog()
   toast('Reply sent privately');await sync()
  }catch(e){warning.textContent=e.message}
  finally{send.disabled=input.disabled=false}
 }
}
function sequencePlayer(d,s,sequence,warning){
 const index=sequence.findIndex(x=>x.id===s.id),video=d.querySelector('video'),img=d.querySelector('img')
 const bars=el('div','story-bars'),controls=el('div','story-controls'),position=el('span','',''+(index+1)+' / '+sequence.length)
 const audio=s.music?new Audio():null
 let paused=false,done=false,elapsed=0,previous=performance.now(),ready=!img||img.complete,hiddenPause=false
 const hasSound=audio||video
 let muted=sessionStorage.getItem('status-muted')==='yes'
 const back=btn('‹',()=>move(-1),'story-skip'),next=btn('›',()=>move(1),'story-skip')
 back.disabled=index<1
 back.setAttribute('aria-label','Previous status');next.setAttribute('aria-label',index+1===sequence.length?'Finish':'Next status')
 const toggle=btn('Pause',()=>setPaused(!paused),'story-toggle'),sound=btn('',()=>{muted=!muted;sessionStorage.setItem('status-muted',muted?'yes':'no');applySound();if(!paused)play()},'story-sound')
 sound.hidden=!hasSound
 function applySound(){
  if(video)video.muted=!!audio||muted
  if(audio)audio.muted=muted
  sound.textContent=muted?'Sound on':'Mute'
 }
 function play(){
  if(done||paused||!ready)return
  if(video&&video.paused)video.play().catch(()=>{if(!done&&!paused)setPaused(true)})
  if(audio&&audio.paused&&!muted&&(!video||video.readyState>=3))audio.play().catch(()=>{
   if(!done&&!paused){muted=true;applySound()}
  })
 }
 function setPaused(value){
  if(done)return
  paused=value;toggle.textContent=paused?'Play':'Pause'
  previous=performance.now()
  if(paused){video?.pause();audio?.pause()}else play()
 }
 function move(step){
  if(done||!$('dialog').open)return
  for(let i=index+step;i>=0&&i<sequence.length;i+=step){
   const upcoming=statuses.find(x=>x.id===sequence[i].id)
   if(upcoming&&upcoming.created+86400000>Date.now()+serverOffset){viewStatus(upcoming,sequence);return}
  }
  closeDialog()
 }
 for(let i=0;i<sequence.length;i++){
  const bar=el('span'),fill=el('i');fill.style.width=i<index?'100%':'0%';bar.append(fill);bars.append(bar)
 }
 const fill=bars.children[index].firstChild
 controls.append(back,position,toggle,sound,next)
 d.querySelector('.dialog-top').after(bars)
 const stage=video||img||d.querySelector('.status-caption')||warning
 stage.after(controls)
 if(audio){
  audio.loop=true;audio.src=apiPath('status/music?id='+encodeURIComponent(s.id))
  audio.onerror=()=>{if(!done)warning.textContent='Music unavailable.'}
  controls.before(el('small','music-badge','♫  Music'))
 }
 applySound()
 if(video){
  video.controls=false
  video.onended=()=>move(1)
  video.addEventListener('playing',()=>{if(!done&&!paused)play()})
  video.onwaiting=()=>audio?.pause()
  video.onclick=()=>setPaused(!paused)
 }
 if(img){
  img.addEventListener('load',()=>{ready=true;previous=performance.now();play()})
  img.addEventListener('error',()=>{ready=true})
  img.onclick=()=>setPaused(!paused)
 }
 const suspend=()=>setPaused(true)
 function visibility(){
  if(document.hidden){hiddenPause=!paused;setPaused(true)}
  else if(hiddenPause){hiddenPause=false;setPaused(false)}
 }
 document.addEventListener('visibilitychange',visibility)
 d.querySelector('.song-credits')?.addEventListener('click',suspend)
 d.querySelector('.song-link')?.addEventListener('click',suspend)
 d.querySelector('.status-actions input')?.addEventListener('focus',suspend)
 d.querySelector('.status-viewers')?.addEventListener('pointerdown',suspend)
 const timer=setInterval(()=>{
  if(done||!$('dialog').open)return
  if(s.created+86400000<=Date.now()+serverOffset||!statuses.some(x=>x.id===s.id)){move(1);return}
  const now=performance.now()
  if(!paused&&ready&&!document.hidden)elapsed+=now-previous
  previous=now
  const ratio=video?(video.duration?video.currentTime/video.duration:0):elapsed/(audio?15000:7000)
  fill.style.width=Math.min(100,100*ratio)+'%'
  if(!video&&!paused&&ratio>=1)move(1)
 },80)
 const cleanup=disposeStory
 disposeStory=()=>{
  done=true;clearInterval(timer);document.removeEventListener('visibilitychange',visibility)
  if(audio){audio.pause();audio.removeAttribute('src');audio.load()}
  if(video){video.onended=null;video.pause()}
  cleanup?.()
 }
 if(document.hidden)visibility();else play()
}
function viewStatus(s,sequence=statuses.filter(x=>x.uid===s.uid).sort((a,b)=>a.created-b.created)){

 const mine=hosted&&s.uid===user.id
 const d=openDialog(mine?'My status':s.name+' · status')
 const stamp=el('small','status-time',date(s.created)+' '+time(s.created))
 const warning=el('div','photo-error')
 let recorded=false
 async function receipt(){
  if(!hosted||mine||recorded||!stamp.isConnected||!$('dialog').open)return
  recorded=true
  try{await api('status/view',{id:s.id})}
  catch{recorded=false;warning.textContent='Could not record this view.'}
 }
 if(s.video){
  const video=el('video','story-video')
  video.setAttribute('aria-label','Status video')
  video.onplaying=receipt
  video.onerror=()=>{if(video.hasAttribute('src'))warning.textContent='Video unavailable or unsupported by this device.'}
  d.append(video)
  disposeStory=watchStatusMedia(video,apiPath('status/video?id='+encodeURIComponent(s.id)))
 }else if(s.photo){
  const img=el('img','status-photo')
  img.alt='Status photo';img.onload=receipt
  img.onerror=()=>img.replaceWith(el('p','','This photo is no longer available.'))
  d.append(img);img.src=photoURL(s.photo)
 }
 const statusText=s.body?.replace(/\r\n/g,'\n')
 const linked=statusText?.match(/(?:^|\n)♫ ([^\n]+)\nhttps:\/\/music\.apple\.com\/in\/song\/(\d{1,15})$/)
 const caption=linked?statusText.slice(0,linked.index):statusText
 const credit=caption?.match(/(?:^|\n)(♫ [^\n]+ \(edited clip\)\nhttps:\/\/commons\.wikimedia\.org\/wiki\/File:[^\n]+\nStatus shared under CC BY-SA [34]\.0 · https:\/\/creativecommons\.org\/licenses\/by-sa\/[34]\.0\/)$/)
 const text=credit?caption.slice(0,credit.index):caption
 if(text)d.append(el('p','status-caption',text))
 if(credit){
  const details=el('details','song-credits')
  details.append(el('summary','',credit[1].split(' — ')[0]+' · Credits'),el('small','',credit[1]))
  d.append(details)
 }
 if(linked){
  const link=songAnchor({name:linked[1],song:linked[2]})
  link.append(el('small','','Listen on Apple Music ↗'))
  d.append(link)
 }
 d.append(stamp,warning)
 if(!s.photo&&!s.video)receipt()
 if(!mine){if(hosted){statusActions(s,d,warning);sequencePlayer(d,s,sequence,warning)}return}
 const viewers=el('section','status-viewers'),heading=el('strong','','Viewed by '+(s.viewCount||0)),people=el('div','viewer-list')
 viewers.append(heading,people);d.append(viewers)
 let timer,disposed=false,last=''
 const cleanup=disposeStory
 disposeStory=()=>{disposed=true;clearTimeout(timer);cleanup?.()}
 async function refresh(){
  if(disposed)return
  if(Date.now()+serverOffset>=s.created+86400000){closeDialog();toast('Status expired');return}
  try{
   const result=await api('status/viewers?id='+encodeURIComponent(s.id))
   if(disposed)return
   const key=JSON.stringify(result.viewers)
   if(last!==key){
    last=key;people.replaceChildren()
    const likes=result.viewers.filter(v=>v.liked).length
    heading.textContent='Viewed by '+result.viewers.length+(likes?' · ♥ '+likes:'')
    if(!result.viewers.length)people.append(el('p','','No views yet.'))
    for(const person of result.viewers){
     const line=el('div','viewer-line'),info=el('div')
     info.append(el('strong','',person.name),el('small','','@'+person.handle))
     if(person.liked){const heart=el('span','liked-by',' ♥');heart.title='Liked your status';info.firstChild.append(heart)}
     line.append(av(person.name,'avatar small'),info,el('small','',time(person.viewed)))
     people.append(line)
    }
   }
  }catch(e){
   if(disposed)return
   if(e.status===404){closeDialog();toast('Status unavailable');return}
   last='';people.replaceChildren(el('p','','Unable to load viewers. Retrying…'))
  }
  if(!disposed)timer=setTimeout(refresh,6000)
 }
 refresh()
 d.append(btn('Delete status',async()=>{
  if(!confirm('Delete this status for everyone?'))return
  await api('status/delete',{id:s.id});closeDialog();await sync()
 },'photo-remove'))
 sequencePlayer(d,s,sequence,warning)
}

'use strict';
function chatPhoto(c){return c.kind==='direct'&&c.id===user?.id+'_'+user?.id?user.photo:c.other?.photo}
const $=s=>document.getElementById(s), el=(tag,cls,text)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
let user=null,chats=[],msgs=[],active=null,tab='chats',filter='all',mode='login',reply=null,signal=0,polling=false,signature='',statuses=[],calls=[],typing=[],lastTyping=0,toastTimer,older=[],call=null,callIce=[],callQueue=Promise.resolve(),generation=0;
const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}),dayFormat=new Intl.DateTimeFormat()
const time=t=>timeFormat.format(new Date(t)),date=t=>dayFormat.format(new Date(t)),initial=n=>(n||'?').split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join(''),chat=()=>chats.find(c=>c.id===active),av=(name,cls='avatar')=>portrait(el('div',cls),name);
function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',3500)}
async function api(p,b,transfer){
 if(hosted&&(p==='message'||(p==='action'&&b?.action==='edit'))&&!/^CC[23]:/.test(b?.body))throw Error('Encryption unavailable. Reload Vynk.')
 const options=b===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}
 const timeout=p.startsWith('live-location')?10000:p==='signal'?(b.payload?.type==='fallback'?4500:10000):p==='ice'?9000:p.startsWith('state?')?12000:0
 if(timeout&&typeof AbortSignal!=='undefined'&&AbortSignal.timeout)options.signal=AbortSignal.timeout(timeout)
 if(hosted&&user&&b!==undefined)options.headers['x-vynk-user']=user.id
 if(hosted&&p.startsWith('state?')&&user&&!call){
  const background=window.VFast?.state(apiPath(p))
  const data=background&&await background.catch(()=>null)
  if(data){
   if(data.status!==200)throw Object.assign(Error(data.body.error||'Sync failed'),{status:data.status})
   return data.body
  }
 }
 if(transfer&&p==='message'&&b.attachment)return ChatPhotos.upload(apiPath(p),options,transfer)
 let r=await fetch(apiPath(p),options);let x=await r.json().catch(()=>{throw Object.assign(Error(r.status===403?'Network or hosting access denied (403). Check your connection and sign in again.':'Unexpected server response. Please retry.'),{status:r.status})});if(!r.ok)throw Object.assign(new Error(x.error||'Request failed'),{status:r.status});if(p==='logout')window.VFast?.logout();return x}
function action(fn){return async (...a)=>{try{await fn(...a)}catch(e){toast(e.message||'Something went wrong')}}}
function btn(text,fn,cls='option'){let b=el('button',cls,text);b.type='button';b.onclick=action(fn);if(b.classList.contains('option'))window.Glass?.actionIcon(b,text);return b}
function openDialog(title){ChatPhotos.reset();stopStory();let d=$('dialog'),c=$('dialogContent');c.replaceChildren();let top=el('div','dialog-top');top.append(el('h2','',title),btn('×',closeDialog,'icon'));c.append(top);if(!d.open&&!AppLock.locked())d.showModal();window.Glass?.sheet(d,top);return c}
function closeDialog(){stopStory();$('dialog').close()}
function clearAuthError(){
 $('authError').textContent=''
 for(const input of $('authForm').querySelectorAll('input')){
  input.removeAttribute('aria-invalid')
  input.removeAttribute('aria-errormessage')
 }
}
function invalidAuth(input,message){
 $('authError').textContent=message
 input.setAttribute('aria-invalid','true')
 input.setAttribute('aria-errormessage','authError')
 input.focus()
}
function setAuth(m){
 mode=m
 const signup=m==='signup';$('signupTab').setAttribute('aria-pressed',String(signup));$('loginTab').setAttribute('aria-pressed',String(!signup));if($('googleLogin'))$('googleLogin').hidden=signup
 if($('quickLogin'))$('quickLogin').hidden=signup
 $('nameLabel').hidden=!signup
 $('authName').required=signup
 $('authSubmit').textContent=signup?'Create account':'Sign in'
 $('loginTab').classList.toggle('selected',!signup)
 $('signupTab').classList.toggle('selected',signup)
 $('authPassword').autocomplete=signup?'new-password':'current-password'
 clearAuthError()
}
$('loginTab').onclick=()=>setAuth('login')
$('signupTab').onclick=()=>setAuth('signup')
$('authForm').oninput=clearAuthError
$('authForm').onsubmit=async e=>{
 e.preventDefault()
 const submit=$('authSubmit'),name=$('authName'),handle=$('authHandle'),password=$('authPassword')
 if(submit.disabled)return
 clearAuthError()
 const signup=mode==='signup'
 if(signup&&!name.value.trim())return invalidAuth(name,'Enter your display name.')
 handle.value=handle.value.trim()
 if(!handle.value)return invalidAuth(handle,'Enter a username.')
 if(!/^[a-zA-Z0-9_]+$/.test(handle.value))return invalidAuth(handle,'Use only letters A–Z, numbers or underscores in your username. Remove spaces and symbols such as @.')
 if(handle.value.length<3||handle.value.length>32)return invalidAuth(handle,'Your username must be 3–32 characters long.')
 if(password.value.length<8||password.value.length>128)return invalidAuth(password,'Your password must be 8–128 characters long.')
 submit.disabled=$('loginTab').disabled=$('signupTab').disabled=true
 submit.textContent=signup?'Creating account…':'Signing in…'
 try{
  await api(mode,{name:name.value.trim(),handle:handle.value,password:password.value})
  password.value=''
  if(signup)setAuth('login')
  await sync()
  if(!user&&!polling&&!$('authError').textContent)$('authError').textContent=signup?'Account created. Sign in to continue.':'Allow cookies for this site and sign in again.'
 }catch(err){
  if(err.status===409&&signup)invalidAuth(handle,'That username is taken. Try another username.')
  else $('authError').textContent=err.status?err.message:'Could not reach Vynk. Check your connection and retry.'
 }finally{
  submit.disabled=$('loginTab').disabled=$('signupTab').disabled=false
  submit.textContent=mode==='signup'?'Create account':'Sign in'
 }
}
function showAuth(){window.VFast?.clear();pauseVoice();voicePositions.clear();if(window.VynkLocation)window.VynkLocation.stop();if(typeof clearOpened==='function')clearOpened();setPins([]);Organize.reset();if($('dialog').open)closeDialog();$('list').replaceChildren();$('messages').replaceChildren();Timeline.clear();resetPhotos();if(user)setAuth('login');$('conversation').hidden=true;$('empty').hidden=false;$('messageQuery').value='';drafts.clear();$('message').value='';window.refreshStickers?.();closeDialog();$('messages').replaceChildren();$('list').replaceChildren();generation++;offlineText.clear();sendingText.clear();pickedFor=null;$('authName').value='';$('authHandle').value='';$('authPassword').value='';user=null;restoreChatStyle();active=null;chats=[];msgs=[];older=[];reply=null;signal=0;signature='';$('app').hidden=true;$('app').classList.remove('chat-open');$('auth').hidden=false;endLocal()}
// Keep the connection warning in the layout instead of repeatedly covering the composer.
const connectionBars=['.side-head','.chat-head'].map(selector=>{
 const bar=el('div','connection-bar')
 bar.hidden=true
 const label=el('span')
 label.setAttribute('role','status')
 bar.append(label,btn('Retry',()=>sync(),'retry-sync'))
 document.querySelector(selector).after(bar)
 return bar
})
function connectionState(failed){
 const message=navigator.onLine===false?'Offline · drafts stay in this tab':'Reconnecting…'
 for(const bar of connectionBars){
  if(bar.hidden===failed)bar.hidden=!failed
  if(failed&&bar.firstChild.textContent!==message)bar.firstChild.textContent=message
 }
}
window.addEventListener('offline',()=>connectionState(true))
window.addEventListener('online',()=>{if(user||$('app').classList.contains('v-local'))sync()})
async function sync(){if(AppLock.locked())return;if(polling){pending=true;return;}polling=true;const g=generation,cid=active;try{let s=await api('state?'+new URLSearchParams({chat:cid||'',signal}));if(g!==generation)return;connectionState(false);if(user&&user.id!==s.user.id){location.reload();return}let first=!user,requested=first&&window.VFast?.finish(s)
const listsChanged=hosted&&Organize.update(s.lists)
let changed=listsChanged||(!first&&JSON.stringify([user.name,user.handle,user.about,user.photo,chats,statuses,calls])!==JSON.stringify([s.user.name,s.user.handle,s.user.about,s.user.photo,s.chats,s.status,s.calls]))||first&&!hosted
if(hosted&&!first)incomingMessage(s.chats)
user=s.user;if(first)restoreChatStyle();chats=s.chats;statuses=s.status;calls=s.calls
if(hosted)window.VFast?.remember(s,cid,first||changed)
// Dispatch ringing and ICE before waiting for read receipts.
for(const sig of s.signals){
 signal=Math.max(signal,sig.id)
 callQueue=callQueue.then(()=>{if(g===generation)return receiveSignal(sig)}).catch(e=>{
  if(g!==generation)return
  if(call?.id===sig.payload.callId&&call.other===sig.sender){
   const failed=call
   if(typeof callIssue==='function')callIssue(failed,'signaling',e)
   endLocal()
   sendSignal(failed,{type:failed.incoming?'decline':'hangup'}).catch(()=>{})
   toast('Call setup failed. Check your connection and call again.')
  }
 })
}
if(hosted&&typeof confirmCallScreen==='function')callQueue.then(()=>{if(g===generation)confirmCallScreen(s)})
$('auth').hidden=true;$('app').hidden=false;portrait($('railAvatar'),user.name,user.photo);if(first&&hosted){localStorage.setItem('cc-returning','1');setTab('chats');if(requested&&chats.some(c=>c.id===requested))action(()=>openChat(requested))();else action(openInvitation)()}if(cid===active&&s.messages){loadingRoom=null;msgs=s.messages;setPins(s.pins||[]);typing=s.typing;renderChat();if(!document.hidden&&!AppLock.locked()&&chat()?.unread&&msgs.length&&(!navigator.userAgent.includes('VynkReadGate/1')||prompt('ConnectChat.readReady','')==='ok')){
 const room=chat()
 await api('read',{cid,through:msgs.at(-1).id})
 if(g!==generation)return
 room.unread=0
 changed=true
}}else if(active&&cid===active&&!chat()){active=null;Timeline.clear();restoreChatStyle();msgs=[];older=[];$('app').classList.remove('chat-open');renderChat()}if(changed)renderList();}catch(e){if(g!==generation)return;if(e.status===401){window.VFast?.clear();if(user||!$('app').hidden)showAuth()}else if(!user)$('authError').textContent=e.message;else if(g===generation)connectionState(true)}finally{polling=false;if(pending){pending=false;queueMicrotask(sync)}}}
function enterView(node,dx,dy){
 if(call||document.hidden)return
 if(window.Glass)return Glass.enter(node,dx,dy)
 if(typeof node.animate!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 node.animate([{transform:'translate3d('+dx+'px,'+dy+'px,0)',opacity:.7},{transform:'none',opacity:1}],{duration:165,easing:'cubic-bezier(.18,.78,.26,1)'})
}
function setTab(t){if(t!==tab)enterView($('list'),0,5);tab=t;$('filters').scrollLeft=0;$('app').dataset.section=t;$('list').scrollTop=0;filter='all';$('search').value='';document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===t);b.setAttribute('aria-pressed',String(b.dataset.tab===t))});$('sectionTitle').textContent={chats:'Chats',updates:'Updates',calls:'Calls',groups:'Groups',settings:'Settings'}[t];$('searchArea').hidden=!['chats','groups'].includes(t);$('filters').hidden=t==='groups';$('newChat').hidden=t==='settings';$('newChat').title=t==='updates'?'Add status':t==='groups'?'New group':'New chat';$('newChat').setAttribute('aria-label',$('newChat').title);document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));renderList()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderList()});$('search').oninput=renderList;
function row(name,subtitle,meta='',unread=0,fn=()=>{},selected=false,photo){let b=btn('',fn,'chat-row'+(selected?' selected':''));let main=el('div','row-main');main.append(el('strong','',name),el('small','',subtitle));let right=el('div','row-meta');right.append(el('span','',meta));if(unread)right.append(el('span','unread',unread));b.append(portrait(el("div","avatar"),name,photo),main,right);return b}
function setting(name,detail,fn){let b=btn('',fn,'setting'),d=el('div');d.append(el('strong','',name),el('small','',detail));b.dataset.setting=name;b.append(optionIcon(name),d);return b}
const appearanceThemes=[
 ['light','Light','Bright background'],
 ['dark','Dark','Deep green background'],
 ['amoled','Deep AMOLED Black','Pure black background']
]
let appearance=appearanceThemes[0]
function applyAppearance(key){
 appearance=appearanceThemes.find(t=>t[0]===key)||appearanceThemes[0]
 const black=appearance[0]==='amoled'
 document.body.classList.toggle('dark',appearance[0]!=='light')
 document.body.classList.toggle('amoled',black)
 document.documentElement.classList.toggle('black-screen',black)
 document.querySelector('meta[name="theme-color"]').content=black?'#000000':appearance[0]==='dark'?'#101118':'#f2f4fa'
 if(navigator.userAgent.includes('ConnectChatAndroid/'))document.title=black?'Vynk — Deep AMOLED Black':appearance[0]==='dark'?'Vynk — Dark':'Vynk — Private messaging'
}
function chooseAppearance(){
 const d=openDialog('Theme')
 for(const theme of appearanceThemes){
  const [key,label,subtitle]=theme
  const option=btn('',()=>{
   applyAppearance(key)
   $('dialog').close()
   renderList()
   try{localStorage.setItem('cc-theme',key)}catch{toast('Theme changed for this session only.')}
  },'theme-option')
  option.dataset.theme=key
  option.setAttribute('aria-pressed',String(appearance===theme))
  const preview=el('span','theme-preview'),copy=el('span','theme-description'),check=el('span','theme-check',appearance===theme?'✓':'')
  check.setAttribute('aria-hidden','true');preview.setAttribute('aria-hidden','true')
  copy.append(el('strong','',label),el('small','',subtitle))
  option.append(preview,copy,check);d.append(option)
 }
 const custom=btn('',()=>customizeChats(),'theme-option customize-chats')
 const desc=el('span','theme-description')
 desc.append(el('strong','','Wallpaper & bubble colours'),el('small','','Default for all chats'))
 custom.append(el('span','wall-icon',''),desc,el('span','theme-check','›'))
 const individual=btn('',selectStyleChat,'theme-option individual-chats')
 const details=el('span','theme-description')
 details.append(el('strong','','Individual chats'),el('small','','Choose a chat to customise'))
 individual.append(el('span','theme-preview'),details,el('span','theme-check','›'))
 d.append(custom,individual)
 $('dialog').scrollTop=0
 d.append(el('small','theme-foot','Your choice is saved on this device.'))
}
function renderList(){if(!user)return;let list=$('list');list.replaceChildren();if(tab==='settings'){list.append(row(user.name,'@'+user.handle,'',0,profile,false,user.photo),...(hosted?[setting('Message yourself','Save notes, photos and files',openSelfChat),setting('Message notifications','Private alerts and sounds',messageSettings)]:[]),setting('Data/Media','Photo quality · '+(ChatPhotos.preferred()==='hd'?'HD':'Standard'),ChatPhotos.settings),setting('Profile',hosted?'Photo, name and about':'Name and about',profile),...(typeof googleEnabled!=='undefined'&&googleEnabled?[setting('Google sign-in','Link or unlink a Google account',()=>googleOptions())]:[]),...(hosted?[setting('Accounts','Add or switch accounts',accountPanel),setting('AI device check','Test photo editing and smart replies',()=>deviceAICheck()),setting('Transfer chats','Move to another phone or computer',transferPanel),setting('Chat lists','Favorites and custom lists',Organize.manage)]:[]),setting('App Lock','Require unlock each time you open Vynk',()=>AppLock.settings()),setting('Account recovery','PIN, emergency codes and trusted devices',()=>Recovery.settings()),setting('Check saved data','Chats, wallpapers and device settings',checkSavedData),setting('Backup & restore','Move from 3.6 or save an encrypted copy',backupDialog),setting('Appearance','Theme · '+appearance[1],chooseAppearance),setting('Privacy & security','Blocking and security information',privacy),setting('Starred messages','Your saved messages in each chat',()=>collection('stars')),...(hosted?[setting('Invite a friend','Share or replace your personal link',()=>inviteDialog())]:[]),setting('Sign out','Sign out of both accounts on this device',async()=>{await api('logout',{});AppLock.signedOut();showAuth()}));return}if(tab==='updates'){list.append(row('My status',hosted?'Share a video, photo or text':'Share a text update','＋',0,statusDialog,false,user.photo));list.append(el('div','list-label','Recent updates · expire after 24 hours'));if(!statuses.length)list.append(el('div','empty-list','No status updates yet.'));if(hosted)list.append(el('div','status-note','When you view a status, its author can see your name.'))
const ordered=[...statuses].sort((a,b)=>a.created-b.created)
if(hosted&&ordered.length>1)list.append(btn('▶  Play all updates',()=>viewStatus(ordered[0],ordered),'play-all'))
const byAuthor=new Map()
for(const s of statuses){if(!byAuthor.has(s.uid))byAuthor.set(s.uid,[]);byAuthor.get(s.uid).unshift(s)}
for(let s of [...byAuthor.values()].flat()){
 const mine=s.uid===user.id
 const label=(s.music?'♫  ':'')+(s.video?'▶ Video'+(s.body?' · '+s.body:''):s.body||'Photo')
 list.append(row(mine?'You':s.name,label,mine&&hosted?'Viewed by '+(s.viewCount||0):time(s.created),0,()=>viewStatus(s),false,s.photo))
};return}if(tab==='calls'){if(hosted)Organize.quickCalls(list);list.append(el('div','list-label','Recent calls'));if(!calls.length)list.append(el('div','empty-list','Your voice and video call history will appear here.'));for(let c of calls){let outgoing=c.caller===user.id,n=outgoing?c.calleeName:c.callerName;list.append(row(n,`${outgoing?'Outgoing':'Incoming'} ${c.kind} · ${c.state}`,time(c.created),0,async()=>{let other=outgoing?c.callee:c.caller;let r=await api('chat',{people:[other]});await openChat(r.id);await startCall(c.kind)}))}return}let search=$('search').value.trim().toLowerCase();let data=chats.filter(c=>(!hosted||Organize.matches(c))&&(c.title+' '+(c.last?.body||'')+' '+c.people.map(x=>x.handle).join(' ')).toLowerCase().includes(search)&&(tab!=='groups'||c.kind!=='direct')&&(filter==='archived'?c.archived:!c.archived)&&(filter!=='unread'||c.unread)&&(filter!=='groups'||c.kind!=='direct'));if(hosted)Organize.tools(list);if(!data.length){
 if(hosted&&!chats.length&&!search&&tab==='chats'&&filter==='all')list.append(welcomeChat())
 else{
  const empty=el('div','empty-list',search?'No matching conversations.':Organize.selected()?'No chats in this list.':filter==='archived'?'No archived chats.':filter==='unread'?'No unread chats.':tab==='groups'||filter==='groups'?'No groups yet.':'No chats yet.')
  if(search)empty.append(btn('Clear search',()=>{$('search').value='';renderList()},'profileSwitch'))
  else if(tab==='groups'||filter==='groups')empty.append(btn('Create a group',()=>newConversation(true),'primary'))
  list.append(empty)
 }
 return
}for(let c of data){let sub=c.last?(c.last.deleted?'This message was deleted':c.last.kind==='text'?c.last.body:`${c.last.kind==='image'?'▧':c.last.kind==='audio'?'♩':'▤'} ${c.last.kind}`):c.kind!=='direct'?`${c.people.length} members`:'Start a conversation';if(drafts.get(c.id))sub='Draft · '+drafts.get(c.id);list.append(row(c.title,(c.pinned?'📌 ':'')+(c.muted?'🔕 ':'')+sub,c.last?time(c.last.created):'',c.unread,()=>openChat(c.id),c.id===active,chatPhoto(c)))}}
let earlierDone=false,loadingRoom=null,renderLimit=36
async function openChat(cid){if(active!==cid)floatVoice();setPins([]);active=cid;renderLimit=36;updateSend();lastTyping=0;earlierDone=false;Timeline.load(cid);restoreChatStyle();$('message').value=drafts.get(cid)||'';window.refreshStickers?.();$('messages').replaceChildren();$('conversation').hidden=true;$('emojiPanel').hidden=true;msgs=[];older=[];reply=null;typing=[];signature='';renderReply();$('messageQuery').value='';$('messageSearch').hidden=true;$('app').classList.add('chat-open');loadingRoom=cid;if(chat())renderChat();await sync();if(active===cid&&chat()&&matchMedia('(min-width:761px)').matches)renderList()}
const thread=$('messages'),latest=$('latest')
const nearEnd=()=>thread.scrollHeight-thread.clientHeight-thread.scrollTop<54
let followEnd=true
function trackEnd(){
 followEnd=nearEnd()
 latest.hidden=followEnd||!active
}
thread.addEventListener('scroll',trackEnd,{passive:true})
latest.onclick=()=>{
 thread.scrollTo({top:thread.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
let sizeFrame
function queueFit(){
 if(!sizeFrame)sizeFrame=requestAnimationFrame(()=>{sizeFrame=0;fitThread()})
}
function fitThread(){
 if(!active||!thread.clientHeight)return
 if(followEnd)thread.scrollTop=thread.scrollHeight
 trackEnd()
}
thread.addEventListener('load',queueFit,true)
thread.addEventListener('loadedmetadata',queueFit,true)
if(window.ResizeObserver)new ResizeObserver(fitThread).observe(thread)
function renderChat(force=false){let c=chat();$('conversation').hidden=!c;$('empty').hidden=!!c;if(!c)return;portrait($('chatAvatar'),c.title,chatPhoto(c));$('compose').hidden=c.kind==='channel'&&c.owner!==user.id;if($('chatTitle').textContent!==c.title)$('chatTitle').textContent=c.title;const subtitle=typing.length?typing.map(t=>t.name).join(', ')+' typing…':c.kind!=='direct'?c.people.map(p=>p.name+(p.tag?' ('+p.tag+')':'')).join(', '):c.other?.online?'online · @'+c.other.handle:c.other?'@'+c.other.handle:'Private notes · Only you';if($('chatSubtitle').textContent!==subtitle)$('chatSubtitle').textContent=subtitle;$('videoCall').hidden=$('voiceCall').hidden=c.kind!=='direct'||!c.other;let query=$('messageQuery').value.toLowerCase()
const live=[...new Map([...older,...msgs].map(m=>[m.id,m])).values()]
const hasEarlier=!earlierDone&&(older.length>0||msgs.length===100)
if(loadingRoom===active&&!live.length&&!query&&window.VFast?.bubbles(active)){
 if(!signature)enterView($('conversation'),10,0)
 signature='preview';return
}
const loadedRows=Timeline.visible(live,hasEarlier).filter(m=>!m.expires||m.expires>Date.now())
const clipped=!query&&loadedRows.length>renderLimit
const all=clipped?loadedRows.slice(-renderLimit):loadedRows
const switched=!signature,sig=JSON.stringify([active,all,query,hasEarlier,c.kind,loadingRoom,c.people.map(p=>[p.id,p.tag])])
if(!force&&sig===signature)return
signature=sig
const box=thread,bottom=nearEnd(),prev=box.scrollTop
const oldTail=box.lastElementChild?.rowKey
const existing=new Map(),next=[],lookup=new Map(loadedRows.map(m=>[m.id,m]))
let anchor,offset
const edge=box.getBoundingClientRect().top
for(const node of box.children){
 if(node.rowKey===undefined)continue
 existing.set(node.rowKey,node)
 if(!bottom&&anchor===undefined&&lookup.has(node.rowKey)&&node.getBoundingClientRect().bottom>edge){
  anchor=node.rowKey;offset=node.getBoundingClientRect().top-edge
 }
}
const append=node=>next.push(node)
if(clipped)append(btn('Load earlier messages',()=>{renderLimit+=48;renderChat(true)},'day'))
else if(hasEarlier&&live.length)append(btn('Load earlier messages',async()=>{
 const cid=active
 const more=await api('history?'+new URLSearchParams({chat:cid,before:live[0].id}))
 if(active!==cid)return
 earlierDone=more.length<100
 older=[...more,...older];renderLimit+=Math.min(more.length,48);renderChat(true)
},'day'))
if(query&&!all.some(m=>(m.body+' '+(m.name||'')).toLowerCase().includes(query)))append(el('div','day','No matches in loaded messages'));if(!all.length)append(el('div','day',loadingRoom===active?'Loading messages…':'Start your conversation here'));let day='';for(let m of all.filter(m=>!query||m.body.toLowerCase().includes(query)||(m.name||'').toLowerCase().includes(query))){let d=date(m.created);if(d!==day){append(el('div','day',d===date(Date.now())?'Today':d));day=d}const quoted=lookup.get(m.reply)
const badge=c.kind==='group'?c.people.find(p=>p.id===m.sender)?.tag:'';const fingerprint=JSON.stringify([{...m,read:undefined},badge,c.kind,quoted?.body,quoted?.senderName,quoted?.kind])
const cached=existing.get(m.id)
if(cached&&cached.fingerprint===fingerprint){
 if(cached.receipt&&cached.wasRead!==m.read){
  cached.receipt.className=m.read?'read':''
  cached.receipt.textContent=m.read?'✓✓':'✓'
  cached.wasRead=m.read
 }
 append(cached);continue
}
let mine=m.sender===user.id,b=el('article','bubble'+(mine?' mine':''));if(c.kind!=='direct'&&!mine)b.append(el('div','sender',m.senderName+(badge?' · '+badge:'')));if(m.reply){let x=quoted;b.append(el('div','quote',x?x.senderName+': '+(x.body||x.kind):'Earlier message'))}if(m.onceKind&&!m.deleted)b.append(onceBubble(m,mine));else if(m.kind!=='text'&&!m.deleted){let url=apiPath('attachment/'+m.id);if(m.kind==='image'){ChatPhotos.item(b,m,url)}else if(m.kind==='audio'||m.kind==='video'){let media=el(m.kind);Timeline.bind(media,m,url);media.controls=true;media.preload='none';b.append(media)}else{let a=el('a','','▤ '+m.name);a.href=url;a.download=m.name;if(m.fileKey)saveLink(a,m);b.append(a)}}if(!m.onceKind&&m.kind==='audio'&&!m.deleted)voiceControls(b,b.querySelector('audio'),m);quickReact(b,m);if(hosted&&m.poll&&!m.deleted&&!m.local)Organize.poll(b,m);else if(m.body&&!(hosted&&c.kind==='group'&&typeof eventCard==='function'&&eventCard(b,m))&&!(typeof VynkLocation!=='undefined'&&VynkLocation.card(b,m)))b.append(ChatLinks.render(m.body));if(m.reactions.length){let r=el('div');for(let v of m.reactions)r.append(el('span','reaction',v.emoji));b.append(r)}let meta=el('div','meta');if(m.encrypted)meta.append(lockMark());if(m.local||m.recovered)meta.append(el('span','restored-mark','Restored'));if(m.starred)meta.append(el('span','','★'));if(m.edited)meta.append(el('span','','edited'));meta.append(el('span','',time(m.created)));if(mine&&!m.local){b.receipt=el('span',m.read?'read':'',m.read?'✓✓':'✓');b.wasRead=m.read;meta.append(b.receipt)}if(!m.onceKind||mine&&!m.deleted){const options=btn('⋮',()=>messageMenu(m),'msgmenu');options.setAttribute('aria-label','Message options');meta.append(options)};b.append(meta);if(hosted&&Timeline.unavailable(m)&&!m.onceKind)b.append(btn('Sync older chats',linkedDevices,'sync-history'))
if(!m.local)b.dataset.messageId=m.id;b.rowKey=m.id;b.fingerprint=fingerprint;append(b)}
// Keep unchanged players mounted, including when history is prepended.
const keep=new Set(next)
for(const node of Array.from(box.children))if(!keep.has(node))node.remove()
let cursor=box.firstChild
for(const node of next){
 if(node===cursor)cursor=cursor.nextSibling
 else box.insertBefore(node,cursor)
}
if(currentVoice&&!currentVoice.isConnected)pauseVoice()
Timeline.release(true)
if(switched)enterView($('conversation'),10,0)
else if(bottom&&!force&&!query&&oldTail!=null&&next.at(-1)?.rowKey>oldTail)enterView(next.at(-1),0,7)
renderReply()
if(switched||bottom||oldTail===undefined&&live.length&&!force)box.scrollTop=box.scrollHeight
else{
 const kept=next.find(n=>n.rowKey===anchor&&anchor!==undefined)
 box.scrollTop=kept?box.scrollTop+kept.getBoundingClientRect().top-edge-offset:prev
}
trackEnd()
}
function lockMark(){
 const mark=el('span','secure-mark')
 mark.title='Encrypted'
 mark.setAttribute('aria-label','Encrypted')
 mark.innerHTML='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="7" width="10" height="8" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2M8 10v2"/></svg>'
 return mark
}
function renderReply(){let r=$('replyBox');r.hidden=!reply;r.replaceChildren();if(reply)r.append(el('div','reply-text','Reply to '+reply.senderName+': '+(reply.body||reply.kind)),btn('×',()=>{reply=null;renderReply()},'icon'))}
let chatPins=[],pinTimer
const pinBar=el('div','pin-bar')
pinBar.hidden=true;$('messages').before(pinBar)
const pinLabel=m=>m.body||m.name||m.kind
function setPins(items){
 const current=items.filter(m=>m.cid===active&&m.pinUntil>Date.now())
 if(current.length===chatPins.length&&JSON.stringify(current)===JSON.stringify(chatPins))return
 clearTimeout(pinTimer)
 chatPins=current
 pinBar.hidden=!chatPins.length
 pinBar.replaceChildren()
 if(!chatPins.length)return
 const top=chatPins[0]
 const view=btn('',pinnedDialog,'pin-open')
 view.append(el('strong','',chatPins.length===1?'📌 Pinned message':'📌 '+chatPins.length+' pinned messages'),el('span','',pinLabel(top)))
 pinBar.append(view)
 pinTimer=setTimeout(()=>setPins(chatPins),Math.max(50,Math.min(2147483000,Math.min(...chatPins.map(p=>p.pinUntil))-Date.now()+5)))
}
function canPin(){return chat()?.kind!=='channel'||chat()?.owner===user.id}
async function changePin(m,days){
 await api('message-pin',{mid:m.id,days})
 closeDialog();await sync();toast(days?'Pinned for everyone':'Message unpinned')
}
function pinChoice(m){
 const d=openDialog('Pin for everyone')
 d.append(el('p','','The pin ends sooner if the message disappears or is deleted.'))
 for(const days of [1,7,30])d.append(btn(days===1?'24 hours':days+' days',()=>changePin(m,days)))
}
function watchMedia(node,finish){
 const dialog=$('dialog')
 const cancel=()=>{if(!node.isConnected||!dialog.open||document.hidden||AppLock.locked())end()}
 const observer=new MutationObserver(cancel)
 function end(){
  observer.disconnect();dialog.removeEventListener('close',cancel)
  document.removeEventListener('visibilitychange',cancel);window.removeEventListener('pagehide',end)
  finish()
 }
 observer.observe(dialog,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})
 dialog.addEventListener('close',cancel);window.addEventListener('pagehide',end)
 document.addEventListener('visibilitychange',cancel)
}
async function sendOnce(file,cid){
 if(!file||active!==cid)return
 const mime=file.type.split(';')[0].toLowerCase(),kind=mime.split('/')[0]
 if(!/^(image\/(jpeg|png|webp|gif)|audio\/(ogg|webm|mpeg|mp4|wav)|video\/(mp4|webm))$/.test(mime))throw Error('Choose a supported photo, MP4, WebM or audio file.')
 if(kind==='image'&&file.size)return ChatPhotos.preview(file,composeState(),true)
 if(!file.size||file.size>10485760)throw Error('Choose a file up to 10 MB.')
 const d=openDialog('Send once to '+chat().title+'?')
 d.append(el('p','',file.name),el('p','','Each recipient can open it once within 14 days or until the chat timer expires. They can still capture it with another device.'))
 const send=btn(kind==='audio'?'Send for one listen':'Send for one view',async()=>{
  if(active!==cid||send.disabled)return
  send.disabled=true
  try{
   const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})
   if(!send.isConnected||!$('dialog').open||AppLock.locked()||cid!==active)return
   await api('message',{cid,onceKind:kind,attachment:{name:'One-time '+kind,mime,data}})
   if(send.isConnected)closeDialog()
   await sync()
  }finally{send.disabled=false}
 },'primary')
 d.append(send,btn('Cancel',closeDialog))
}
function onceMenu(){
 const cid=active,d=openDialog('View once')
 const picker=el('input');picker.type='file';picker.accept='image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/*';picker.hidden=true
 picker.onchange=action(()=>sendOnce(picker.files[0],cid))
 d.append(el('p','','Choose a photo, video or recording. Each person gets one opening across all their devices.'),picker,btn('Choose photo, video or audio',()=>picker.click()),btn('Record video once',()=>videoNote(true)),btn('Record voice once',async()=>{
  await recordVoice(true)
 }))
}
function onceBubble(m,mine){
 const label={audio:'Voice message',image:'Photo',video:'Video'}[m.onceKind]
 const b=btn((m.kind==='image'&&ChatPhotos.description(m)?ChatPhotos.description(m)+' · ':'')+(mine?label+' · Sent once':m.opened?'Opened · '+label:!m.fileKey?'Unavailable on this device':label+' · Open once'),()=>openOnce(m),'once-chip')
 b.prepend(el('span','once-number','1'))
 b.disabled=!!(mine||m.opened||!m.fileKey||m.kind!==m.onceKind)
 return b
}
function openOnce(m){
 const d=openDialog(m.kind==='audio'?'Listen once':'View once')
 const status=el('p','','Opening uses your one chance, even if the connection fails. Closing or leaving this screen ends playback.')
 const open=btn('Open now',async()=>{
  if(open.disabled||m.cid!==active)return
  open.disabled=true;status.textContent='Opening…'
  let ended=false,url,media
  watchMedia(status,()=>{
   ended=true
   if(media){media.pause?.();media.removeAttribute('src');media.remove()}
   if(url)URL.revokeObjectURL(url)
   if(status.isConnected&&$('dialog').open)closeDialog()
  })
  try{
   const r=await fetch(apiPath('open-once'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mid:m.id}),cache:'no-store'})
   if(!r.ok)throw Error(r.status===410?'Already opened or expired.':'This item is unavailable.')
   const blob=await CCrypto.unpack(await r.arrayBuffer(),m.fileKey,m.cid,m.mime)
   if(ended||active!==m.cid||!status.isConnected||document.hidden||AppLock.locked())return
   url=URL.createObjectURL(blob)
   media=el(m.kind==='image'?'img':m.kind,'once-media')
   media.oncontextmenu=e=>e.preventDefault();media.draggable=false
   open.remove();status.textContent='This item disappears when you leave.'
   d.append(media);media.src=url
   media.onerror=()=>{status.textContent='This device could not play the file.'}
   if(m.kind!=='image'){
    media.playsInline=true;media.disablePictureInPicture=true
    media.onended=closeDialog
    const play=btn('Play',async()=>{await media.play();play.remove()},'primary')
    d.append(play);media.play().then(()=>play.remove()).catch(()=>{})
   }
  }catch(e){if(!ended)status.textContent=e.message}
  finally{await sync()}
 },'primary')
 d.append(status,open)
}
async function speechText(blob,status,job){
 const context=new OfflineAudioContext(1,1,16000)
 const audio=await context.decodeAudioData(await blob.arrayBuffer())
 if(audio.duration>300)throw Error('Choose a voice message under five minutes.')
 if(job.cancelled)return
 const language=job.language||'en'
 status.textContent='Loading speech engine…'
 const worker=job.model=new Worker(language==='en'?'/speech-worker.js':'/indic-worker.js')
 return new Promise((resolve,reject)=>{
  worker.onmessage=({data})=>{
   if(data.progress)status.textContent=typeof data.progress==='string'?data.progress:'Transcribing on this device…'
   else if(data.error)reject(Error(data.error))
   else resolve(data.text)
  }
  worker.onerror=()=>reject(Error('Speech engine unavailable.'))
  const samples=audio.getChannelData(0).slice()
  worker.postMessage(language==='en'?samples:{language,samples},[samples.buffer])
 })
}
function transcript(m){
 const d=openDialog('Voice transcript')
 const names={en:'English',hi:'Hindi',or:'Odia'}
 const select=el('select','speech-select')
 select.setAttribute('aria-label','Spoken language')
 for(const [id,name] of Object.entries({en:'English',hi:'हिन्दी · Hindi',or:'ଓଡ଼ିଆ · Odia'})){
  const option=el('option','',name);option.value=id;select.append(option)
 }
 const remembered=localStorage.getItem('cc-spoken-'+user.id)
 if(Object.hasOwn(names,remembered))select.value=remembered
 const note=el('p',''),status=el('p','speech-result')
 status.setAttribute('role','status')
 const start=btn('',async()=>{
  const language=select.value
  localStorage.setItem('cc-spoken-'+user.id,language)
  start.disabled=select.disabled=true;status.textContent='Preparing audio…'
  const job={language}
  let timer
  watchMedia(status,()=>{job.cancelled=true;job.model?.terminate();clearTimeout(timer);status.textContent=''})
  try{
   const blob=m.fileKey?await sealedBlob(m):await fetch(apiPath('attachment/'+m.id)).then(r=>{if(!r.ok)throw Error('Voice message unavailable.');return r.blob()})
   const text=await Promise.race([speechText(blob,status,job),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Transcription timed out. Try again on Wi-Fi.')),language==='en'?180000:900000)})])
   if(!job.cancelled){status.lang=language;status.textContent=text||'No speech detected.';select.disabled=false;start.disabled=false;start.textContent='Transcribe again'}
  }catch(e){if(!job.cancelled){status.textContent=e.message;start.disabled=select.disabled=false}}
  finally{clearTimeout(timer);job.model?.terminate();job.model=null}
 },'primary')
 select.onchange=()=>{
  start.textContent='Transcribe in '+names[select.value]
  note.textContent=select.value==='en'?'English · about 45 MB on first use.':(select.value==='hi'?'About 505 MB':'About 210 MB')+' on first use. Use Wi-Fi. Requires a device with plenty of free memory. AI4Bharat IndicConformer · CC BY 4.0.'
  status.textContent=''
 }
 select.onchange()
 const clear=btn('Remove downloaded Hindi and Odia models',async()=>{
  if(select.disabled)return
  await caches.delete('cc-speech-v1');status.textContent='Language cache cleared on this device.'
 })
 clear.hidden=!window.caches
 d.append(el('p','','Choose the language spoken in the recording. Audio stays on this device. Up to five minutes. Transcripts may contain errors.'),select,note,start,status,clear)
}
async function videoNote(once=false){
 const cid=active,account=user.id
 if(call)throw Error('Finish your call before recording.')
 if(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia)throw Error('Video recording is unavailable on this device.')
 const d=openDialog('Video message'),preview=el('video','note-preview'),status=el('p','','Allow camera and microphone access to preview.')
 const dialog=$('dialog'),chunks=[]
 let stream,rec,url,clock,clip,done=false
 const valid=()=>!done&&dialog.open&&preview.isConnected&&cid===active&&user?.id===account&&!AppLock.locked()
 const release=()=>{clearInterval(clock);stream?.getTracks().forEach(t=>t.stop());preview.srcObject=null}
 const cleanup=()=>{
  if(done)return
  done=true
  if(rec?.state==='recording')rec.stop()
  release();if(url)URL.revokeObjectURL(url)
  observer.disconnect();dialog.removeEventListener('close',cleanup)
  document.removeEventListener('visibilitychange',visibility)
 }
 const visibility=()=>{if(document.hidden&&valid()){cleanup();closeDialog()}}
 const observer=new MutationObserver(()=>{if(!valid())cleanup()})
 preview.playsInline=true;preview.muted=true;preview.autoplay=true
 const record=btn('Start recording',()=>{
  if(!valid()||!stream)return
  const type=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
  rec=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:720000,audioBitsPerSecond:48000})
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  rec.onerror=()=>{cleanup();closeDialog();toast('Recording failed. Please try again.')}
  rec.onstop=()=>{
   if(!valid()){cleanup();return}
   release()
   const mime=rec.mimeType.split(';')[0]
   clip=new File(chunks,'Video message.'+(mime==='video/mp4'?'mp4':'webm'),{type:mime})
   preview.autoplay=false;preview.muted=false;preview.controls=true
   preview.src=url=URL.createObjectURL(clip)
   stop.hidden=true;retry.hidden=false
   send.hidden=!clip.size||clip.size>10485760
   status.textContent=send.hidden?'Record a shorter clip.':'Preview before sending.'
  }
  rec.start()
  const start=Date.now()
  record.hidden=true;stop.hidden=false
  const tick=()=>{
   const left=Math.max(0,60-Math.floor((Date.now()-start)/1000))
   status.textContent='Recording · '+left+' seconds left'
   if(!left)finish()
  }
  clock=setInterval(tick,250);tick()
 },'primary')
 function finish(){clearInterval(clock);if(rec?.state==='recording')rec.stop()}
 const stop=btn('Stop recording',finish,'primary')
 const retry=btn('Record again',()=>{cleanup();return videoNote()})
 const send=btn('Send video',async()=>{
  if(!valid()||!clip||send.disabled)return
  if(once===true)return sendOnce(clip,cid)
  send.disabled=retry.disabled=true
  try{
   const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(clip)})
   if(!valid())return
   await api('message',{cid,body:'',attachment:{name:clip.name,mime:clip.type,data}})
   if(valid()){cleanup();closeDialog()}
   await sync()
  }finally{send.disabled=retry.disabled=false}
 },'primary')
 record.hidden=stop.hidden=retry.hidden=send.hidden=true
 d.append(preview,status,record,stop,send,retry)
 observer.observe(d,{childList:true})
 dialog.addEventListener('close',cleanup)
 document.addEventListener('visibilitychange',visibility)
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:true})
  if(!valid()){release();cleanup();return}
  preview.srcObject=stream;record.hidden=false;status.textContent='Ready · up to 60 seconds'
 }catch{if(valid())status.textContent='Camera or microphone unavailable. Check permissions.';cleanup()}
}
function dateSearch(){
 const cid=active,d=openDialog('Search by date')
 const field=el('input'),results=el('div')
 field.type='date';field.setAttribute('aria-label','Message date')
 const today=new Date()
 field.value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
 field.max=field.value
 let request=0
 async function find(before,more){
  const start=new Date(field.value+'T00:00:00'),end=new Date(start)
  if(!Number.isFinite(+start))throw Error('Choose a date.')
  end.setDate(end.getDate()+1)
  const ticket=++request
  if(!more)results.replaceChildren()
  const page=await api('history?'+new URLSearchParams({chat:cid,from:+start,to:+end,before:before||''}))
  if(ticket!==request||cid!==active||!d.isConnected)return
  more?.remove()
  if(!page.length&&!before)results.append(el('p','','No messages on this date.'))
  for(const m of page.reverse()){
   const row=btn('',()=>jumpMessage(m),'option day-result')
   row.append(el('strong','',m.senderName+' · '+time(m.created)),el('span','',pinLabel(m)))
   results.append(row)
  }
  if(page.length===100){
   const next=btn('Earlier on this day',()=>find(page.at(-1).id,next))
   results.append(next)
  }
 }
 field.onchange=()=>{request++;results.replaceChildren()}
 d.append(field,btn('Find messages',()=>find(),'primary'),results)
}
if(hosted){
 const calendar=btn('Date',dateSearch,'option date-button')
 calendar.title='Search by date'
 $('closeSearch').before(calendar)
}
async function jumpMessage(m){
   const cid=active
   if(cid!==m.cid)return
   $('messageQuery').value=''
   while(![...older,...msgs].some(x=>x.id===m.id)&&!earlierDone){
    const first=older[0]||msgs[0]
    if(!first||first.id<=m.id)break
    const more=await api('history?'+new URLSearchParams({chat:cid,before:first.id}))
    if(active!==cid||!$('dialog').open)return
    earlierDone=more.length<100;older=[...more,...older]
    if(!more.length)break
   }
   renderLimit=Math.max(renderLimit,older.length+msgs.length)
   closeDialog();renderChat(true)
   const target=$('messages').querySelector('[data-message-id="'+m.id+'"]')
   if(!target)return toast('Message unavailable')
   target.scrollIntoView({block:'center'});target.animate([{outline:'3px solid #00b98b'},{outline:'3px solid transparent'}],1800)
}
function pinnedDialog(){
 const d=openDialog('Pinned messages')
 for(const m of chatPins){
  const card=el('div','pin-card')
  card.append(el('strong','',m.senderName),el('p','',pinLabel(m)),el('small','','Pinned until '+new Date(m.pinUntil).toLocaleString()))
  card.append(btn('Show in chat',()=>jumpMessage(m)))
  if(canPin())card.append(btn('Unpin',()=>changePin(m,0)))
  d.append(card)
 }
}
const voicePositions=new Map()
let currentVoice=null
function pauseVoice(){
 closeVoiceDock()
 if(currentVoice){currentVoice.pause();currentVoice=null}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseVoice()})
window.addEventListener('pagehide',pauseVoice)
let voiceDock=null
function closeVoiceDock(){
 const d=voiceDock
 if(!d)return
 voiceDock=null
 const media=d.querySelector('audio')
 if(media===currentVoice)currentVoice=null
 media.pause()
 media.savePosition()
 d.remove()
 media.removeAttribute('src');media.load()
 Timeline.release(true)
}
function floatVoice(){
 const media=currentVoice
 if(!media||voiceDock||media.paused||media.ended||!media.isConnected)return
 if(media.expiring||document.hidden||AppLock.locked()){pauseVoice();return}
 const dock=el('aside','voice-dock')
 dock.setAttribute('aria-label','Voice message player')
 const name=el('strong','',media.voiceTitle||'Voice message')
 const close=btn('×',closeVoiceDock,'icon')
 close.setAttribute('aria-label','Close voice player')
 dock.append(name,close)
 document.body.append(dock)
 voiceDock=dock
 if(dock.moveBefore&&media.getRootNode()===document)dock.moveBefore(media,close)
 else{
  dock.insertBefore(media,close)
  media.play().catch(()=>{})
 }
}
let waveQueue=Promise.resolve()
function addWave(media,b){
 const canvas=el('canvas','voice-track')
 canvas.width=720;canvas.height=88;canvas.hidden=true
 canvas.tabIndex=0;canvas.setAttribute('role','slider')
 canvas.setAttribute('aria-label','Seek voice message')
 canvas.setAttribute('aria-valuemin','0');canvas.setAttribute('aria-valuemax','100')
 b.insertBefore(canvas,media)
 let peaks,duration
 const paint=()=>{
  if(!peaks||!canvas.isConnected)return
  const ctx=canvas.getContext('2d'),ratio=Math.min(1,media.currentTime/duration||0)
  ctx.clearRect(0,0,720,88)
  ctx.fillStyle=getComputedStyle(canvas).color
  for(let i=0;i<peaks.length;i++){
   ctx.globalAlpha=i<ratio*peaks.length?1:.36
   const h=6+peaks[i]*78
   ctx.fillRect(i*9+1,44-h/2,6,h)
  }
  ctx.globalAlpha=1
  canvas.setAttribute('aria-valuenow',String(Math.round(100*ratio)))
  canvas.setAttribute('aria-valuetext',Math.floor(media.currentTime)+' of '+Math.ceil(duration)+' seconds')
 }
 const seek=t=>{
  if(!duration||!media.src)return
  const apply=()=>{try{media.currentTime=Math.min(duration,Math.max(0,t));paint()}catch{}}
  if(media.readyState)apply()
  else{media.addEventListener('loadedmetadata',apply,{once:true});media.load()}
 }
 canvas.onclick=e=>{const r=canvas.getBoundingClientRect();seek(duration*(e.clientX-r.left)/r.width)}
 canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault()
  seek(e.key==='Home'?0:e.key==='End'?duration:media.currentTime+(e.key==='ArrowRight'?5:-5))
 }
 media.addEventListener('timeupdate',paint)
 media.addEventListener('seeked',paint)
 media.drawWave=blob=>{
  waveQueue=waveQueue.then(async()=>{
   if(!canvas.isConnected||document.hidden)return
   const bytes=await blob.arrayBuffer()
   if(!canvas.isConnected)return
   const decoded=await new OfflineAudioContext(1,1,8000).decodeAudioData(bytes)
   if(!canvas.isConnected||!decoded.duration)return
   duration=decoded.duration
   const values=new Float32Array(80)
   let peak=.001
   for(let c=0;c<decoded.numberOfChannels;c++){
    const channel=decoded.getChannelData(c)
    for(let i=0;i<channel.length;i++){
     const n=Math.floor(i*80/channel.length),v=Math.abs(channel[i])
     if(v>values[n])values[n]=v
     if(v>peak)peak=v
    }
   }
   peaks=values.map(v=>Math.sqrt(v/peak))
   canvas.hidden=false;paint()
  }).catch(()=>{canvas.hidden=true})
 }
}

function voiceControls(b,media,m){
 media.voiceTitle=chat()?.title
 media.expiring=!!m.expires
 addWave(media,b)
 const id=JSON.stringify([user.id,active,m.id])
 const key='vynk-playback:'+user.id
 const speeds=[1,1.5,2]
 const read=()=>{try{const n=Number(localStorage.getItem(key));return speeds.includes(n)?n:1}catch{return 1}}
 function rate(n){
  media.defaultPlaybackRate=media.playbackRate=n
  speed.textContent=n+'×'
  speed.setAttribute('aria-label','Playback speed '+n+' times. Change speed')
 }
 const speed=btn('',()=>{
  const n=speeds[(speeds.indexOf(media.playbackRate)+1)%speeds.length]
  try{localStorage.setItem(key,String(n))}catch{}
  rate(n)
  for(const other of thread.querySelectorAll('audio'))if(other!==media&&other.applyRate)other.applyRate(n)
 },'voice-speed')
 media.applyRate=rate;rate(read())
 const controls=el('div','voice-actions')
 controls.append(speed)
 if(hosted&&!m.local)controls.append(btn('Transcribe',()=>transcript(m),'transcribe'))
 b.append(controls)
 const remember=()=>{
  if(media.ended||media.currentTime<.25){voicePositions.delete(id);return}
  voicePositions.set(id,media.currentTime)
  if(voicePositions.size>100)voicePositions.delete(voicePositions.keys().next().value)
 }
 media.addEventListener('loadedmetadata',()=>{
  const t=voicePositions.get(id)
  if(t&&(!Number.isFinite(media.duration)||t<media.duration-.1))try{media.currentTime=t}catch{}
 })
 media.savePosition=remember
 media.onplay=()=>{
  if(voiceDock?.contains(media)){currentVoice=media;return}
  if(currentVoice!==media)pauseVoice()
  currentVoice=media
 }
 media.onpause=()=>{if(media.hasAttribute("src"))remember()}
 media.ontimeupdate=()=>{if(!media.paused&&media.isConnected)remember()}
 media.onended=()=>{voicePositions.delete(id);if(voiceDock?.contains(media))closeVoiceDock();if(currentVoice===media)currentVoice=null}
}
function reactionPicker(m){
 const dd=openDialog('React to message'),grid=el('div','quick-emojis')
 const owner=user.id,cid=active,g=generation
 const key='vynk-reactions:'+owner
 const options=['👍','❤️','😂','😮','😢','🙏','🔥','👏','😍','🎉','💯','🤝','😅','🤔','👀','✅']
 let order=[]
 try{order=JSON.parse(localStorage.getItem(key)||'[]').filter(v=>options.includes(v))}catch{}
 const list=[...new Set([...order,...options])]
 const choose=async emoji=>{
  if(owner!==user?.id||cid!==active||generation!==g||!grid.isConnected)return
  await api('action',{mid:m.id,action:'react',emoji})
  if(generation!==g)return
  if(emoji)try{localStorage.setItem(key,JSON.stringify([emoji,...list.filter(x=>x!==emoji)]))}catch{}
  if(grid.isConnected)closeDialog()
  await sync()
 }
 for(const emoji of list){
  const button=btn(emoji,()=>choose(emoji),'quick-emoji')
  button.setAttribute('aria-pressed',String(m.reactions.some(x=>x.uid===owner&&x.emoji===emoji)))
  grid.append(button)
 }
 dd.append(grid,btn('Remove reaction',()=>choose('')))
}
function quickReact(b,m){
 if(m.onceKind||m.deleted||m.local)return
 const allowed=t=>!t.closest('button,a,input,textarea,video,audio,img,select,[role="button"]')
 b.addEventListener('dblclick',e=>{if(allowed(e.target)&&!$('dialog').open){e.preventDefault();reactionPicker(m)}})
 // Wait for the completed click so its synthetic mouse event cannot hit the picker.
 let previous
 b.addEventListener('click',e=>{
  if(!allowed(e.target)||e.pointerType!=='touch'||$('dialog').open){previous=null;return}
  if(previous&&Math.hypot(previous.clientX-e.clientX,previous.clientY-e.clientY)<20&&e.timeStamp-previous.timeStamp<360){
   previous=null;e.preventDefault();reactionPicker(m)
  }else previous=e
 })
}
function meterFor(stream,canvas){
 let ctx,raf
 try{
  ctx=new AudioContext()
  const analyser=ctx.createAnalyser()
  analyser.fftSize=1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const samples=new Uint8Array(analyser.fftSize),bars=new Float32Array(56)
  const pen=canvas.getContext('2d')
  let last=0
  function paint(now){
   raf=requestAnimationFrame(paint)
   if(now-last<65)return
   last=now;analyser.getByteTimeDomainData(samples)
   let peak=0
   for(const s of samples)peak=Math.max(peak,Math.abs(s-128))
   bars.copyWithin(0,1);bars[bars.length-1]=Math.min(1,peak/80)
   pen.clearRect(0,0,560,96);pen.fillStyle=getComputedStyle(canvas).color
   bars.forEach((level,i)=>{const h=6+level*84;pen.fillRect(i*10+2,48-h/2,6,h)})
  }
  canvas.hidden=false
  ctx.resume().catch(()=>{})
  paint(0)
 }catch{canvas.hidden=true}
 return ()=>{cancelAnimationFrame(raf);if(ctx)ctx.close().catch(()=>{})}
}
function messageMenu(m){if(m.local)return Timeline.localMenu(m);let d=openDialog('Message options');if(m.onceKind){if(m.sender===user.id)d.append(btn('Delete for everyone',async()=>{await api('action',{mid:m.id,action:'delete'});closeDialog();await sync()},'danger'));return}if(hosted&&m.sender!==user.id&&m.kind==='text'&&!m.deleted&&!m.poll&&m.body&&!Timeline.unavailable(m))d.append(btn('Smart replies',()=>smartReplies(m)));if(hosted&&!m.deleted&&canPin())d.append(chatPins.some(x=>x.id===m.id)?btn('Unpin message',()=>changePin(m,0)):btn('Pin message',()=>pinChoice(m)));d.append(btn('Reply',()=>{reply=m;renderReply();closeDialog();$('message').focus()}),btn(m.starred?'Unstar':'Star',async()=>{await api('action',{mid:m.id,action:'star'});closeDialog();await sync()}),btn('React',()=>reactionPicker(m)),btn('Copy text',async()=>{await navigator.clipboard.writeText(m.body);closeDialog();toast('Copied')}));if(!m.deleted){if(m.body)d.append(btn('Forward text',()=>{let dd=openDialog('Forward to');for(let c of chats)dd.append(btn(c.title,async()=>{if(m.encrypted&&!encrypted(c.id)&&!confirm('Forward as unencrypted text?'))return;await api('message',{cid:c.id,body:m.body});closeDialog();toast('Forwarded');await sync()}))}));if(m.sender===user.id&&!m.poll&&!m.fileKey&&!Timeline.unavailable(m))d.append(btn('Edit message',()=>{let dd=openDialog('Edit message'),i=el('textarea');i.value=m.body;dd.append(i,btn('Save',async()=>{await api('action',{mid:m.id,action:'edit',body:i.value});closeDialog();await sync()},'primary'))}));if(m.sender===user.id)d.append(btn('Delete for everyone',()=>{let dd=openDialog('Delete message?');dd.append(el('p','','The message will be removed from the conversation.'),btn('Delete',async()=>{await api('action',{mid:m.id,action:'delete'});closeDialog();await sync()},'danger'))}))}}
async function openSelfChat(){
 const g=generation,c=await api('self-chat',{})
 if(g!==generation||AppLock.locked())return
 closeDialog();setTab('chats');await openChat(c.id)
}
function messageSettings(){
 const d=openDialog('Message notifications')
 d.append(el('p','','New messages show a private alert without the message text. Mute individual conversations in the chat menu.'))
 if(navigator.userAgent.includes('ConnectChatAndroid/')){
  d.append(el('p','','In Vynk 5.16 or later, turn on Alerts in the top bar and allow notifications. For sound and vibration, open the Android toolbar menu → Message notifications. In 5.20.0 open the Android toolbar menu → Message alert check. Firebase verified means a test push arrived. Polling fallback keeps messages working until push is verified. Keep the listener on for calls.'))
 }else if('Notification' in window){
  const key='vynk.notify.'+user.id,on=localStorage.getItem(key)==='1'&&Notification.permission==='granted'
  d.append(el('p','','Browser notifications work while Vynk is running in a background tab.'),btn(on?'Disable browser notifications':'Enable browser notifications',async()=>{
   if(!on&&await Notification.requestPermission()!=='granted')throw Error('Allow notifications in browser settings first.')
   localStorage.setItem(key,on?'0':'1');closeDialog()
  }))
 }
}
function incomingMessage(rooms){
 const previous=new Map(chats.map(c=>[c.id,c.last?.id||0]))
 const incoming=rooms.filter(c=>c.unread&&!c.muted&&!c.archived&&c.last&&!c.last.deleted&&c.last.sender!==user.id&&c.last.id>(previous.get(c.id)||0)&&(document.hidden||active!==c.id))
 if(!incoming.length)return
 if(!document.hidden){toast('New message · '+incoming[0].title);return}
 if(!('Notification' in window)||Notification.permission!=='granted'||localStorage.getItem('vynk.notify.'+user.id)!=='1')return
 const options={body:'New message',tag:'vynk-message'}
 navigator.serviceWorker?.getRegistration().then(r=>r?.active?r.showNotification('Vynk',options):new Notification('Vynk',options)).catch(()=>{})
}
function newConversation(group=false){let channel=group==='channel';let d=openDialog(channel?'New announcement channel':group?'New group':'New chat'),i=el('input');i.placeholder=hosted?'Enter an exact username':'Search by name or username';let results=el('div'),selected=new Set(),title=el('input');title.placeholder='Group name';if(group)d.append(title);if(hosted&&!group)d.append(btn('Message yourself',openSelfChat),btn('Invite a friend by link',()=>inviteDialog()));d.append(i,results);let req=0;async function search(){let n=++req,people=await api('users?q='+encodeURIComponent(i.value));if(n!==req)return;results.replaceChildren();if(!people.length)results.append(el('p','','No matches. Enter a username or share an invitation.'));for(let p of people){let r=el('label','choice');r.append(av(p.name,'avatar small'));if(group){let cb=el('input');cb.type='checkbox';cb.checked=selected.has(p.id);cb.onchange=()=>cb.checked?selected.add(p.id):selected.delete(p.id);r.append(cb,el('span','',p.name+' · @'+p.handle))}else r.append(btn(p.name+' · @'+p.handle,async()=>{let c=await api('chat',{people:[p.id]});closeDialog();setTab('chats');await openChat(c.id)},''));results.append(r)}}i.oninput=action(search);action(search)();if(group)d.append(btn('Create group',async()=>{let c=await api('chat',{kind:channel?'channel':'group',title:title.value,people:[...selected]});closeDialog();setTab('chats');await openChat(c.id)},'primary'));else d.append(btn('Create a group instead',()=>newConversation(true)));i.focus()}
function statusDialog(){if(hosted)return editPhoto(false);let d=openDialog('Create status'),i=el('textarea');i.placeholder='What’s on your mind?';d.append(i,el('p','','Visible to people in your conversations for 24 hours.'),btn('Post status',async()=>{await api('status',{body:i.value});closeDialog();await sync()},'primary'))}
function profile(){if(hosted)return editPhoto(true);let d=openDialog('Edit profile'),n=el('input'),a=el('input');n.value=user.name;a.value=user.about;n.placeholder='Display name';a.placeholder='About';d.append(el('p','','@'+user.handle),n,a,btn('Save changes',async()=>{await api('profile',{name:n.value,about:a.value});closeDialog();await sync()},'primary'))}
function privacy(){let d=openDialog('Privacy & security');d.append(el('p','','Your username is searchable. Share invite links only with trusted people. The hosted 4.9 client encrypts new chat text, files and poll content by default. Older clients may send plaintext. Device keys come from the server without independent identity verification or forward secrecy. Back up before clearing storage. Status, reaction and voting data and chat metadata remain visible to the service.'),el('p','','To block or unblock a contact, open their conversation and use its options menu.'))}
$('newChat').onclick=()=>tab==='updates'?statusDialog():newConversation(tab==='groups');$('emptyStart').onclick=()=>newConversation();$('back').onclick=()=>{floatVoice();$('app').classList.remove('chat-open');window.Glass?.back();active=null;Timeline.clear();restoreChatStyle();renderChat();renderList()};$('sideMenu').onclick=()=>{let d=openDialog('Options');d.append(btn('New conversation',()=>newConversation()),btn('New group',()=>newConversation(true)),btn('Settings',()=>{closeDialog();setTab('settings')}))};
$('chatMenu').onclick=()=>{let c=chat();if(!c)return;let d=openDialog(c.title);if(hosted)Organize.menu(d,c);if(hosted&&c.kind!=='channel'&&(c.kind!=='direct'||c.other))d.append(btn('① View once',onceMenu));if(hosted&&canPin())d.append(btn('Video message',()=>videoNote()));d.append(btn('Wallpaper & bubble colours',()=>customizeChats(c),'option chat-appearance'));for(let [key,name] of [['pinned','Pin conversation'],['muted','Mute conversation'],['archived','Archive conversation']])d.append(btn((c[key]?'Undo: ':'')+name,async()=>{await api('chatpref',{cid:c.id,key,value:!c[key]});closeDialog();await sync()}));d.append(btn('Conversation info',()=>{let dd=openDialog(c.title);for(let p of c.people)dd.append(el('p','',p.name+' · @'+p.handle))}),btn('Starred messages',()=>collection('stars',c.id)),btn('Shared media & files',()=>collection('media',c.id)));if(c.kind==='group'&&c.owner===user.id)d.append(btn('Manage group',()=>manage(c)));if(c.kind==='direct'&&c.other)for(let value of [true,false])d.append(btn(value?'Block contact':'Unblock contact',async()=>{await api('block',{other:c.other.id,value});closeDialog();toast(value?'Contact blocked':'Contact unblocked')}))};
$('findMessage').onclick=()=>{$('messageSearch').hidden=false;$('messageQuery').focus()};$('messageQuery').oninput=()=>renderChat(true);$('closeSearch').onclick=()=>{$('messageSearch').hidden=true;$('messageQuery').value='';renderChat(true)};
// Snapshot the recipient, text and reply before asynchronous file reads or uploads.
function composeState(){
 return {cid:active,gen:generation,text:$('message').value,quote:reply}
}
function finishDraft(snapshot){
 const {cid,gen,text,quote}=snapshot
 if(gen!==generation)return
 if(drafts.get(cid)===text)drafts.delete(cid)
 if(active!==cid)return
 if($('message').value===text)$('message').value=''
 if(reply===quote){reply=null;renderReply()}
 window.refreshStickers?.()
}
const sendingText=new Set()
// One cancelable draft per conversation, in memory only. Never replay a POST
// whose acknowledgement may have been lost, or send after a session change.
const offlineText=new Map()
async function retryOffline(){
 if(!user||AppLock.locked()||document.hidden||!navigator.onLine)return
 for(const [cid,snapshot] of offlineText){
  if(!navigator.onLine||AppLock.locked()||document.hidden)return
  if(sendingText.has(cid))continue
  offlineText.delete(cid)
  const current=active===cid?$('message').value:drafts.get(cid)
  if(snapshot.gen!==generation||snapshot.owner!==user?.id||current!==snapshot.text||
     !chats.some(x=>x.id===cid)||snapshot.quote?.id!==(active===cid?reply?.id:undefined)){
   toast('Queued message changed. Review the draft and send again.');continue
  }
  try{await submitText(snapshot)}catch{toast('Delivery unconfirmed. Check the chat before resending.')}
 }
}
window.addEventListener('online',retryOffline)
document.addEventListener('visibilitychange',retryOffline)
function updateSend(){
 const busy=sendingText.has(active),button=$('compose').querySelector('.send')
 button.disabled=busy
 button.setAttribute('aria-busy',String(busy))
 button.setAttribute('aria-label',busy?'Sending message':'Send message')
}
$('compose').onsubmit=action(async e=>{
 e.preventDefault()
 const snapshot=composeState(),{cid,gen,text,quote}=snapshot
 if(!cid||!text.trim()||sendingText.has(cid))return
 if(!navigator.onLine){
  connectionState(true)
  if(offlineText.has(cid)){offlineText.delete(cid);toast('Queued send cancelled. Draft kept.');return}
  offlineText.set(cid,{...snapshot,owner:user?.id})
  toast('Queued in this tab. Edit or tap Send again while offline to cancel.');return
 }
 offlineText.delete(cid)
 await submitText(snapshot)
})
async function submitText(snapshot){
 const {cid,gen,text,quote}=snapshot
 sendingText.add(cid);updateSend()
 try{
  await api('message',{cid,body:text,reply:quote?.id})
  if(gen!==generation)return
  finishDraft(snapshot)
  await sync()
  if(active===cid&&generation===gen)thread.scrollTop=thread.scrollHeight
 }finally{
  if(gen===generation){
   sendingText.delete(cid);updateSend()
   if(cid===active&&!$('dialog').open&&!AppLock.locked()&&!document.hidden)$('message').focus()
  }
 }
}
$('message').oninput=()=>{
 if(offlineText.delete(active))toast('Queued send cancelled.')
 if(!active)return
 const value=$('message').value
 if(value)drafts.set(active,value);else drafts.delete(active)
 window.refreshStickers?.()
 if(navigator.onLine&&value&&Date.now()-lastTyping>1800){lastTyping=Date.now();api('typing',{cid:active}).catch(()=>{})}
}
$('emoji').onclick=()=>{$('emojiPanel').hidden=!$('emojiPanel').hidden}
for(const emoji of ['😀','😂','❤️','👍','🙏','🎉','🔥','😍','😢','🤔','👋','✅','💚','😎','🥳','✨']){
 $('emojiPanel').append(btn(emoji,()=>{
  const input=$('message')
  if(input.value.length-input.selectionEnd+input.selectionStart+emoji.length>input.maxLength)return
  input.setRangeText(emoji,input.selectionStart,input.selectionEnd,'end')
  input.oninput();input.focus()
 },''))
}
let pickedFor=null
$('attach').onclick=()=>{pickedFor=composeState();$('file').click()}
$('file').onchange=action(async()=>{
 const file=$('file').files[0],snapshot=pickedFor||composeState()
 $('file').value='';pickedFor=null
 if(snapshot.cid!==active||snapshot.gen!==generation||AppLock.locked())return
 await sendFile(file,snapshot)
})
function readFileData(file){
 return new Promise((resolve,reject)=>{
  const r=new FileReader()
  r.onload=()=>resolve(r.result.split(',')[1])
  r.onerror=r.onabort=()=>reject(Error('Could not read this file. Please choose it again.'))
  r.readAsDataURL(file)
 })
}
async function sendFile(file,snapshot=composeState()){
 if(!file||!snapshot.cid)return
 if(navigator.onLine===false)throw Error('Reconnect to send an attachment.')
 if(!file.size)throw Error('This file is empty.')
 if(ChatPhotos.supported(file))return ChatPhotos.preview(file,snapshot)
 if(file.size>10485760)throw Error('Maximum file size is 10 MB')
 const {cid,gen,text,quote}=snapshot
 const data=await readFileData(file)
 if(gen!==generation||cid!==active||AppLock.locked())return
 await api('message',{cid,body:text,reply:quote?.id,attachment:{name:file.name,mime:file.type,data}})
 if(gen!==generation)return
 finishDraft(snapshot)
 await sync()
 if(cid===active&&gen===generation)toast('Attachment sent')
}
$('record').onclick=action(()=>recordVoice(false))
async function recordVoice(once){
 if(!active||!chat())return
 if(call||typeof room!=='undefined'&&room)throw Error('Finish your call before recording.')
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Voice recording is unavailable here.')
 pauseVoice()
 const cid=active,gen=generation,quote=reply
 const d=openDialog(once?'One-time voice message':'Voice message')
 const panel=el('div','voice-panel'),clock=el('strong','voice-time','0:00'),note=el('p','','Waiting for microphone…')
 note.setAttribute('role','status')
 const preview=el('audio','voice-review')
 preview.controls=true;preview.hidden=true
 const parts=[]
 let stream,rec,url,timer,clip,done=false
 const valid=()=>!done&&panel.isConnected&&$('dialog').open&&cid===active&&gen===generation&&!AppLock.locked()&&!document.hidden
 const wave=el('canvas','voice-wave')
 wave.width=560;wave.height=96;wave.hidden=true;wave.setAttribute('aria-hidden','true')
 let stopMeter,started,elapsed=0
 const pause=btn('Pause recording',()=>{
  if(!valid()||!rec)return
  if(rec.state==='recording'){
   rec.pause()
   elapsed+=performance.now()-started
   stream.getAudioTracks().forEach(t=>t.enabled=false)
   clock.classList.remove('live');pause.textContent='Resume recording'
   note.textContent='Paused · microphone muted'
  }else if(rec.state==='paused'){
   rec.resume();started=performance.now()
   stream.getAudioTracks().forEach(t=>t.enabled=true)
   clock.classList.add('live');pause.textContent='Pause recording'
   note.textContent='Recording · up to 5 minutes'
  }
 })
 pause.hidden=true
 function release(){
  stopMeter?.();stopMeter=null
  clearInterval(timer)
  stream?.getTracks().forEach(t=>t.stop())
 }
 function dispose(){
  done=true
  if(rec){
   rec.onstop=rec.ondataavailable=rec.onerror=null
   if(rec.state!=='inactive')try{rec.stop()}catch{}
  }
  release()
  preview.pause()
  if(url)URL.revokeObjectURL(url)
  if(panel.isConnected&&$('dialog').open)closeDialog()
 }
 function fail(){
  const show=valid()
  dispose()
  if(show)toast('Could not record audio. Check microphone access and try again.')
 }
 const stop=btn('Stop recording',()=>{
  if(rec&&rec.state!=='inactive'){pause.disabled=stop.disabled=true;rec.stop()}
 },'primary')
 const discard=btn('Discard recording',dispose)
 const send=btn(once?'Send for one listen':'Send voice message',async()=>{
  if(!clip||!valid()||send.disabled)return
  send.disabled=discard.disabled=true
  preview.pause()
  try{
   const data=await readFileData(clip)
   if(!valid())return
   await api('message',{cid,...(once?{onceKind:'audio'}:{reply:quote?.id}),attachment:{name:clip.name,mime:clip.type,data}})
   if(valid()){
    if(!once&&reply===quote){reply=null;renderReply()}
    dispose()
   }
   if(generation===gen)await sync()
  }catch(e){if(valid())note.textContent=e.message||'Could not send. Try again.'}
  finally{send.disabled=discard.disabled=false}
 },'primary')
 send.hidden=stop.hidden=true
 panel.append(el('small','','To '+chat().title),clock,wave,note,preview,pause,stop,send,discard)
 d.append(panel)
 watchMedia(panel,dispose)
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(!valid()){release();return}
  rec=new MediaRecorder(stream,{audioBitsPerSecond:48000})
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  rec.onerror=fail
  rec.onstop=()=>{
   release()
   if(!valid())return
   const mime=(rec.mimeType||parts[0]?.type||'audio/webm').split(';')[0]
   const ext=mime==='audio/mp4'?'m4a':mime==='audio/ogg'?'ogg':'webm'
   clip=new File(parts,'Voice message.'+ext,{type:mime})
   pause.hidden=stop.hidden=true;clock.classList.remove('live')
   if(!clip.size||clip.size>10485760){note.textContent='Recording empty or above 10 MB. Please try again.';return}
   preview.src=url=URL.createObjectURL(clip)
   send.hidden=preview.hidden=false
   note.textContent=once?'The recipient can listen once. Check the audio before sending.':'Listen before sending.'
  }
  rec.start()
  started=performance.now()
  stopMeter=meterFor(stream,wave)
  pause.hidden=typeof rec.pause!=='function'||typeof rec.resume!=='function'
  stop.hidden=false;clock.classList.add('live')
  note.textContent='Recording · up to 5 minutes'
  timer=setInterval(()=>{
   const seconds=Math.floor((elapsed+(rec.state==='recording'?performance.now()-started:0))/1000)
   clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
   if(seconds>=300)stop.click()
  },250)
 }catch{fail()}
}
function showCall(c,incoming=false){$('callOverlay').hidden=false;$('callName').textContent=c.name;$('callAvatar').textContent=initial(c.name);$('callText').textContent=incoming?'Incoming '+c.kind+' call…':'Connecting…';$('acceptCall').hidden=!incoming;$('toggleMic').hidden=incoming;$('toggleCam').hidden=incoming||c.kind!=='video';$('toggleMic').textContent='Mute';$('toggleCam').textContent='Camera off';$('localVideo').hidden=c.kind!=='video';$('remoteVideo').hidden=c.kind!=='video';$('endCall').textContent=incoming?'Decline':'End call'}
async function sendSignal(c,p){await api('signal',{target:c.other,payload:{...p,callId:c.id,kind:c.kind}})}
async function peer(c){if(!navigator.mediaDevices||!window.RTCPeerConnection)throw Error('Calls need HTTPS or localhost and a supported browser');let stream=await navigator.mediaDevices.getUserMedia({audio:true,video:c.kind==='video'});if(call!==c){stream.getTracks().forEach(t=>t.stop());throw Error('Call ended')}c.stream=stream;let pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});c.pc=pc;stream.getTracks().forEach(t=>pc.addTrack(t,stream));$('localVideo').srcObject=stream;pc.ontrack=e=>{$('remoteVideo').srcObject=e.streams[0];$('remoteVideo').play().catch(()=>{});$('callText').textContent='Connected'};pc.onicecandidate=e=>{if(e.candidate){if(!c.sent)c.outIce.push(e.candidate.toJSON());else sendSignal(c,{type:'ice',candidate:e.candidate.toJSON()}).catch(()=>{})}};pc.onconnectionstatechange=()=>{if(pc.connectionState==='connected')$('callText').textContent='Connected';if(pc.connectionState==='failed'&&call===c){endLocal();sendSignal(c,{type:'hangup'}).catch(()=>{});toast('Connection failed. Try another network.')}};return pc}
async function applyCallIce(c,candidate){
 if(call!==c||c.relay||c.ending)return
 if(!c.pc?.remoteDescription||c.waitingForRestart){
  if(c.inIce.length<256)c.inIce.push(candidate)
  return
 }
 try{await c.pc.addIceCandidate(candidate)}catch(error){
  if(call===c&&!c.relay&&typeof callIssue==='function')callIssue(c,'remote-ice',error)
 }
}
async function flush(c){
 c.sent=true
 // Trickle candidates independently. A stalled candidate must not delay other paths.
 for(const candidate of c.outIce.splice(0)){
  if(call!==c||c.relay)return
  sendSignal(c,{type:'ice',candidate}).catch(()=>{})
 }
 if(c.pc.remoteDescription&&!c.waitingForRestart)for(const candidate of c.inIce.splice(0)){
  if(call!==c||c.relay)return
  await applyCallIce(c,candidate)
 }
}
async function startCall(kind){let other=chat()?.other;if(!other||call||room)throw Error('Select a direct chat and end any current call');let c={id:crypto.randomUUID(),other:other.id,name:other.name,kind,incoming:false,outIce:[],inIce:[],sent:false};call=c;showCall(c);try{let pc=await peer(c);let offer=await pc.createOffer();await pc.setLocalDescription(offer);if(call!==c)return;await sendSignal(c,{type:'offer',sdp:pc.localDescription.toJSON()});if(call!==c){await sendSignal(c,{type:'hangup'}).catch(()=>{});return}if(!c.answered){$('callText').textContent='Ringing…';expireCall(c)}await flush(c)}catch(e){if(call===c){endLocal();throw e}}}
async function receiveSignal(s){let v=s.payload;if(v.type==='offer'){if(Date.now()-s.created>60000)return;if(call||room){await sendSignal({id:v.callId,other:s.sender,kind:v.kind},{type:'decline'});return}let who=chats.find(c=>c.other?.id===s.sender)?.other;call={id:v.callId,other:s.sender,name:who?.name||'Contact',kind:v.kind==='video'?'video':'voice',incoming:true,offer:v.sdp,outIce:[],inIce:[],sent:false};showCall(call,true);ring(call);expireCall(call);return}let c=call;if(!c||c.id!==v.callId||c.other!==s.sender)return;if(v.type==='ice'){await applyCallIce(c,v.candidate)}if(v.type==='answer'&&c.pc){c.answered=true;clearTimeout(c.timer);stopCallTone(c);await c.pc.setRemoteDescription(v.sdp);await flush(c)}if(v.type==='hangup'||v.type==='decline'){endLocal();toast(v.type==='decline'?'Call declined':'Call ended')}}
function expireCall(c){
 c.timer=setTimeout(()=>{if(call!==c||c.answered)return;endLocal();toast('Call timed out');sendSignal(c,{type:c.incoming?'decline':'hangup'}).catch(()=>{})},45000)
}
function endLocal(){let c=call;call=null;if(c){clearTimeout(c.timer);stopCallTone(c);c.pc?.close();c.stream?.getTracks().forEach(t=>t.stop())}$('callOverlay').hidden=true;$('localVideo').srcObject=null;$('remoteVideo').srcObject=null}
$('voiceCall').onclick=action(()=>startCall('voice'));$('videoCall').onclick=action(()=>startCall('video'));$('acceptCall').onclick=action(async()=>{let c=call;if(!c)return;try{clearTimeout(c.timer);stopCallTone(c);showCall(c);let pc=await peer(c);await pc.setRemoteDescription(c.offer);let answer=await pc.createAnswer();await pc.setLocalDescription(answer);await sendSignal(c,{type:'answer',sdp:pc.localDescription.toJSON()});c.incoming=false;await flush(c)}catch(e){await sendSignal(c,{type:'decline'}).catch(()=>{});endLocal();throw e}});$('endCall').onclick=action(async()=>{let c=call;if(!c)return;endLocal();await sendSignal(c,{type:c.incoming?'decline':'hangup'})});$('toggleMic').onclick=()=>{let track=call?.stream?.getAudioTracks()[0];if(track){track.enabled=!track.enabled;$('toggleMic').setAttribute('aria-pressed',String(!track.enabled));$('toggleMic').textContent=track.enabled?'Mute':'Unmute'}};$('toggleCam').onclick=()=>{let track=call?.stream?.getVideoTracks()[0];if(track){track.enabled=!track.enabled;$('toggleCam').setAttribute('aria-pressed',String(!track.enabled));$('toggleCam').textContent=track.enabled?'Camera off':'Camera on'}};
try{applyAppearance(localStorage.getItem('cc-theme'))}catch{applyAppearance('light')}
window.addEventListener('storage',e=>{if(e.key==='cc-theme'){applyAppearance(e.newValue);if(tab==='settings')renderList();if($('dialog').open&&$('dialog').querySelector('.theme-option'))chooseAppearance()}});
setupUI();if(hosted)$('railAvatar').onclick=profile;if(!hosted&&'serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});window.addEventListener('DOMContentLoaded',()=>sync(),{once:true});setInterval(()=>{if(user||$('app').classList.contains('v-local'))sync()},hosted?2000:1250);

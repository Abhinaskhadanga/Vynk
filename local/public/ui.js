'use strict'
const hosted=!!window.hostedChat, drafts=new Map()
let pending=false
function apiPath(path){return '/api/'+path}
function portrait(node,name,photo){
 if(!photo&&!node.dataset.photo&&node.dataset.label===name)return node
 node.dataset.label=name
 if(photo&&node.dataset.photo===photo&&node.firstElementChild)return node
 node.dataset.photo=photo||''
 if(photo)paintPhoto(node,photo)
 node.textContent=initial(name)
 node.style.backgroundColor=['#d7ede5','#f6d4c2','#e7ddfa','#ffe5aa','#cde4ff'][name.length%5]
 return node
}
function viewPhoto(src,name,source){
 const d=openDialog(name),img=el('img'),a=el('a','option','Download photo')
 img.src=a.href=src;img.alt=a.download=name;d.append(img,a);window.Glass?.photo(source,img)
}
async function collection(view,cid=''){
 const d=openDialog(view==='media'?'Shared media & files':'Starred messages'),list=el('div')
 d.append(list)
 async function load(before=''){
  const rows=await api('collection?'+new URLSearchParams({view,chat:cid,before}))
  if(!rows.length)list.append(el('p','',before?'End of list':'Nothing saved here yet.'))
  for(const m of rows){
   const item=el('div','saved'),src=apiPath('attachment/'+m.id)
   item.append(el('small','',chats.find(c=>c.id===m.cid)?.title+' · '+m.senderName+' · '+date(m.created)))
   if(m.kind==='image'){const img=el('img');Timeline.bind(img,m,src,false);img.alt=m.name;img.onclick=()=>viewPhoto(img.src,m.name,img);item.append(img)}
   if(m.body)item.append(el('div','',m.body))
   if(m.name){const a=el('a','',m.name);a.href=src;a.download=m.name;if(m.fileKey)saveLink(a,m);item.append(a)}
   if(!cid)item.append(btn('Open chat',()=>{closeDialog();return openChat(m.cid)}))
   list.append(item)
  }
  if(rows.length===50){const more=btn('Show earlier',()=>{more.remove();return load(rows.at(-1).id)});list.append(more)}
 }
 await load()
}
async function manage(c){
 const d=openDialog('Manage group'),title=el('input')
 const change=async(action,target)=>{await api('group',{action,cid:c.id,title:title.value,target});closeDialog();await sync();toast('Group updated')}
 title.value=c.title
 d.append(title,btn('Save name',()=>change('rename'),'primary'),el('h3','','Members'))
 for(const p of c.people)if(p.id!==user.id)d.append(btn('Remove '+p.name,()=>{if(confirm('Remove '+p.name+'?'))return change('remove',p.id)}))
 d.append(el('h3','','Add members'),el('p','','New members can see previous unencrypted messages.'))
 const search=el('input'),results=el('div');search.placeholder='Search people';d.append(search,results)
 search.oninput=action(async()=>{const term=search.value,users=await api('users?q='+encodeURIComponent(term));if(term!==search.value)return;results.replaceChildren();for(const p of users)if(!c.people.some(x=>x.id===p.id))results.append(btn('Add '+p.name,()=>change('add',p.id)))})
 await search.oninput()
}
function setupUI(){
 if(hosted){
  document.querySelector('.side-foot').replaceChildren(btn('Invite a friend',()=>inviteDialog(),'profileSwitch'))
  if(navigator.userAgent.includes('ConnectChatAndroid/'))document.querySelector('.auth-panel').append(btn('AI device check',()=>deviceAICheck(),'option'))
  document.querySelector('.auth-card p').textContent=location.hash.startsWith('#join=')?'You have a chat invitation. Set up your account or sign in to continue.':'Chat, share photos and make voice and video calls.'
  document.querySelector('.auth-card small').textContent='Messages and files use device keys. Back up your chats before clearing app data.'
  document.querySelector('.empty h2').textContent='Who would you like to chat with?'
  document.querySelector('.empty p').textContent='Send a personal invite link or find a friend by their exact username.'
  $('emptyStart').before(btn('Share my invite link',()=>inviteDialog(),'primary'))
  $('emptyStart').className='profileSwitch'
  $('emptyStart').textContent='Find by username'
  setAuth(location.hash.startsWith('#join=')||!localStorage.getItem('cc-returning')?'signup':'login')
  window.addEventListener('hashchange',()=>{
   if(user)action(openInvitation)()
   else if(location.hash.startsWith('#join=')){setAuth('signup');document.querySelector('.auth-card p').textContent='You have a chat invitation. Set up your account or sign in to continue.'}
  })
 }
 const icons={
 chats:'M21 11a9 9 0 0 1-12 8L3 21l2-5a9 9 0 1 1 16-5Z M8 10h8M8 14h5',
 updates:'M11 3a9 9 0 0 0-8 8m0 3a9 9 0 1 0 11-11M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 calls:'M6 3H4Q2 3 3 8Q6 19 17 21Q21 22 21 19V16L16 14L14 16Q9 14 8 10L10 8L8 3Z',
 groups:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20q0-6 8-6t8 6M17 5q5 3 0 6m2 4q3 1 3 5',
 settings:'M9 3l1-1h4l1 3 3 1 3 1 1 4-2 2 1 4-3 3-3-1-2 3H9l-1-3-4-1-2-4 2-3-1-4 4-2Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 videoCall:'M5 6h9q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V8q0-2 2-2ZM16 10l6-4v12l-6-4',
 findMessage:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 newChat:'M13 4H5q-2 0-2 2v13q0 2 2 2h13q2 0 2-2v-8M9 15l1-4 9-9 3 3-9 9Z',
 attach:'M20 11l-8 8a6 6 0 0 1-9-9l8-8a4 4 0 0 1 6 6l-8 8a2 2 0 0 1-3-3l8-8',
 emoji:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1',
 record:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4',
 send:'M3 3l19 9-19 9 3-9Z M6 12h15'
 }
 icons.latest="M12 4v15m-7-7 7 7 7-7"
 icons.back="M20 12H4m7-7-7 7 7 7"
 icons.voiceCall=icons.calls
 for(const [key,path] of Object.entries(icons)){
 const node=$(key)||document.querySelector('[data-tab="'+key+'"]')||document.querySelector('.'+key)
 node.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
 if(key==='findMessage')document.querySelector('.search span').innerHTML=node.innerHTML
 }
 micIcon=$('record').innerHTML
 $('chatAvatar').onclick=$('chatTitle').onclick=()=>$('chatMenu').click()
 $('message').addEventListener('paste',action(async e=>{const f=e.clipboardData.files[0];if(f){e.preventDefault();if(confirm('Send '+f.name+' in this chat?'))await sendFile(f)}}))
}
let micIcon=''

async function inviteDialog(reset=false){
 const d=openDialog('Invite a friend'),loading=el('p','','Getting your link…')
 d.append(loading)
 const {token}=await api('invite',{reset})
 if(!loading.isConnected)return
 loading.remove()
 const origin=location.origin==='https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site'?'https://vynk.prajwal-9637.chatgpt.site':location.origin
 const link=origin+'/#join='+token
 const field=el('input');field.readOnly=true;field.value=link;field.onclick=()=>field.select()
 const copy=btn('Copy invite link',async()=>{
  try{await navigator.clipboard.writeText(link);copy.textContent='Link copied'}
  catch{field.select();copy.textContent='Select and copy the link above'}
 },'primary')
 d.append(el('p','','Anyone with this link can start a chat with you after signing in. Share it only with people you trust.'),field,copy)
 if(navigator.share)d.append(btn('Share…',async()=>{try{await navigator.share({title:'Vynk',text:'Chat with me on Vynk',url:link})}catch(e){if(e.name!=='AbortError')throw e}}))
 d.append(btn('Replace this link',()=>{if(confirm('Stop the old link from opening new chats? Existing conversations will stay.'))return inviteDialog(true)}))
}
async function openInvitation(){
 if(!location.hash.startsWith('#join=')||!user)return
 const token=location.hash.slice(6)
 let contact
 try{contact=await api('resolve',{token})}catch(e){if([400,404].includes(e.status))history.replaceState(null,'','/');throw e}
 const d=openDialog('Chat invitation')
 d.append(row(contact.name,'@'+contact.handle,'',0,connect),el('p','','Starting this chat shares your display name and username with this person.'),btn('Start chat',connect,'primary'),btn('Cancel',()=>{history.replaceState(null,'','/');closeDialog()}))
 async function connect(){
  const room=await api('chat',{people:[contact.id],invite:token})
  history.replaceState(null,'','/')
  closeDialog();setTab('chats');await openChat(room.id)
 }
}

let chimeAudio
document.addEventListener('pointerdown',()=>{
 if(window.AudioContext&&!chimeAudio)chimeAudio=new AudioContext()
 if(chimeAudio?.state==='suspended')chimeAudio.resume().catch(()=>{})
})
function stopCallTone(c){
 clearInterval(c.ringer)
 for(const oscillator of c.tones||[]){
  oscillator.disconnect()
  try{oscillator.stop()}catch{}
 }
 c.tones?.clear()
}
function ring(c){
 c.tones=new Set()
 const tone=()=>{
  if(!chimeAudio||chimeAudio.state!=='running'||call!==c||!c.incoming)return
  for(const [i,hz] of [660,880].entries()){
   const o=chimeAudio.createOscillator(),g=chimeAudio.createGain(),t=chimeAudio.currentTime+i*.21
   o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.09,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.35)
   c.tones.add(o);o.onended=()=>{c.tones.delete(o);g.disconnect()}
   o.connect(g);g.connect(chimeAudio.destination);o.start(t);o.stop(t+.36)
  }
 }
 tone();c.ringer=setInterval(tone,2600)
}

const optionPaths={
 'Profile':'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 'App Lock':'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 'Account recovery':'M14 14a6 6 0 1 0-4-4l-8 8v4h5v-3h3v-2zM16 8h.1',
 'Privacy & security':'M12 2l9 4v5q-1 8-9 11-8-3-9-11V6zM8 12l3 3 5-6',
 'Appearance':'M12 3a9 9 0 1 0 0 18q3 0 2-3t3-3q5 0 4-5a9 9 0 0 0-9-7M7 11h.2M10 7h.2M15 8h.2M17 11h.2',
 'Starred messages':'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 'Backup & restore':'M6 18a5 5 0 0 1-1-9 7 7 0 0 1 14 1 4 4 0 0 1-1 8M12 21V11m-4 4 4-4 4 4',
 'Invite a friend':'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
 'Find by username':'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 'Call alerts':'M3 17h18l-2-4V9a7 7 0 1 0-14 0v4zM10 21h4M12 2V1',
 'Call connection':'M4 20v-3m5 3v-7m5 7V9m5 11V4',
 'Sign out':'M10 4H3v16h7M9 12h12m-5-5 5 5-5 5'
}
function optionIcon(label){
 const i=el('span','option-icon')
 i.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(optionPaths[label]||'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-8 2v4')+'"/></svg>'
 return i
}
function welcomeChat(){
 const area=el('section','welcome-chat')
 const art=el('div','conversation-art')
 area.append(art,el('h2','','Start a conversation'),el('p','','Invite a friend with a link or look them up by username.'))
 const share=btn('Invite a friend',()=>inviteDialog(),'primary')
 const find=btn('Find by username',()=>newConversation(),'find-user')
 share.prepend(optionIcon('Invite a friend'))
 find.prepend(optionIcon('Find by username'))
 area.append(share,find)
 return area
}

// Android system Back follows the same navigation as the on-screen controls.
function appBack(){
 if($('dialog').open){closeDialog();return true}
 if(!user)return false
 if(active){
  if(!$('emojiPanel').hidden){$('emojiPanel').hidden=true;return true}
  if(!$('messageSearch').hidden){$('closeSearch').click();return true}
  $('back').click()
  return true
 }
 if($('search').value||filter!=='all'||tab!=='chats'){setTab('chats');return true}
 return false
}

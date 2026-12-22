// Private, revisioned chat lists. Poll results are visible to conversation members.
const Organize=(()=>{
 const fav='favorites'
 let revision=-1,items=[]
 const selected=()=>items.find(x=>x.key===filter)
 function reset(){
  revision=-1;items=[]
  $('filters').querySelectorAll('.custom-filter').forEach(b=>b.remove())
 }
 function update(data){
  if(!data||revision>=data.revision)return false
  const x=$('filters').scrollLeft
  reset()
  revision=data.revision
  items=[data.items.find(i=>i.key===fav)||{key:fav,name:'Favorites',rooms:[]},...data.items.filter(i=>i.key!==fav)]
  if(!selected()&&!['all','unread','groups','archived'].includes(filter))filter='all'
  for(const item of items){
   const b=btn(item.name,()=>{
    filter=item.key
    $('filters').querySelectorAll('[data-filter]').forEach(t=>t.classList.toggle('active',t===b))
    renderList()
   },'custom-filter')
   b.dataset.filter=item.key
   if(item.key===fav)$('filters').querySelector('[data-filter=unread]').after(b)
   else $('filters').append(b)
  }
  const addList=btn('+ List',()=>edit(),'custom-filter')
  addList.title='Create chat list';addList.setAttribute('aria-label',addList.title)
  $('filters').append(addList)
  $('filters').querySelectorAll('[data-filter]').forEach(t=>t.classList.toggle('active',t.dataset.filter===filter))
  $('filters').scrollLeft=x
  return true
 }
 async function save(next,version){
  const available=new Set(chats.map(c=>c.id)),g=generation
  const result=await api('lists',{revision:version,items:next.map(i=>({...i,rooms:i.rooms.filter(id=>available.has(id))}))})
  if(g!==generation)return
  update(result);closeDialog();renderList();toast('Chat lists saved')
 }
 function check(label,value){
  const line=el('label','list-check'),box=el('input')
  box.type='checkbox';box.checked=value
  line.append(box,el('span','',label))
  return {line,box}
 }
 function edit(item){
  const version=revision,snapshot=items,locked=item?.key===fav
  const d=openDialog(locked?'Favorites':item?'Edit list':'New list')
  const name=el('input')
  name.placeholder='List name';name.maxLength=40;name.value=item?.name||''
  if(!locked)d.append(name)
  d.append(el('p','','Only you can see this list. Archived chats stay in Archived.'))
  const choices=chats.map(c=>{
   const {line,box}=check(c.title,item?.rooms.includes(c.id)||false)
   d.append(line);return {box,id:c.id}
  })
  d.append(btn('Save list',()=>{
   const value={name:name.value.trim(),key:item?.key||crypto.randomUUID(),rooms:choices.filter(c=>c.box.checked).map(c=>c.id)}
   return save(item?snapshot.map(i=>i===item?value:i):[...snapshot,value],version)
  },'primary'))
  if(item&&!locked)d.append(btn('Delete list',()=>openDialog('Delete list?').append(el('p','','Your chats will be kept.'),btn('Delete list',()=>save(snapshot.filter(i=>i!==item),version),'primary'))))
 }
 function manage(){
  const d=openDialog('Chat lists')
  for(const i of items)d.append(btn(i.name,()=>edit(i)))
  d.append(btn('New list',()=>edit(),'primary'))
 }
 function tools(list){
  const i=selected()
  if(i)list.append(btn(i.key===fav?'Manage favorites':'Edit list',()=>edit(i)))
 }
 function quickCalls(list){
  const favorites=chats.filter(c=>c.other&&!c.archived&&items[0]?.rooms.includes(c.id))
  if(favorites.length)list.append(el('div','list-label','Favorites'))
  for(const c of favorites)list.append(row(c.title,'Voice or video call','',0,()=>{
   const d=openDialog(c.title)
   for(const kind of ['voice','video'])d.append(btn(kind==='voice'?'Voice call':'Video call',async()=>{
    closeDialog();await openChat(c.id)
    if(chat()?.id===c.id)await startCall(kind)
   }))
  },false,c.other.photo))
 }
 function menu(d,c){
  const version=revision,[first,...rest]=items
  if(!first)return
  const has=first.rooms.includes(c.id)
  d.append(btn(has?'Remove from favorites':'Add to favorites',()=>save([{...first,rooms:has?first.rooms.filter(id=>id!==c.id):[...first.rooms,c.id]},...rest],version)),
   btn('Chat lists',manage),btn('Create poll',()=>create(c.id)))
 }
 function create(cid){
  const d=openDialog('Create poll'),question=el('input'),fields=el('div','poll-fields')
  question.placeholder='Question';question.maxLength=240
  const add=btn('+ Add option',option)
  function option(){
   if(fields.children.length>=12)return
   const input=el('input')
   input.placeholder='Option '+(fields.children.length+1);input.maxLength=90
   fields.append(input);add.hidden=fields.children.length>=12
  }
  option();option()
  const {line,box}=check('Allow multiple answers',false)
  const send=btn('Send poll',async()=>{
   if(send.disabled)return
   send.disabled=true
   try{
    const options=Array.from(fields.children,x=>x.value.trim()).filter(Boolean)
    await api('message',{cid,poll:{question:question.value.trim(),options,multi:box.checked}})
    closeDialog();await sync()
   }finally{send.disabled=false}
  },'primary')
  d.append(question,fields,add,line,el('p','','Chat members can see names and votes. Questions and options are encrypted. Vote numbers and names are visible to the service.'),send)
  question.focus()
 }
 function poll(b,m){
  const p=m.poll,own=p.votes.find(v=>v.uid===user.id)?.choices||[],card=el('div','poll-card')
  card.onclick=e=>e.stopPropagation()
  card.append(el('strong','',p.question),el('small','',(p.multi?'Choose one or more':'Choose one')+' · Votes visible to members'))
  p.options.forEach((label,i)=>{
   const count=p.votes.filter(v=>v.choices.includes(i)).length,on=own.includes(i)
   const button=btn('',async()=>{
    const choices=on?own.filter(x=>x!==i):p.multi?[...own,i]:[i]
    const g=generation
    card.querySelectorAll('button').forEach(t=>t.disabled=true)
    try{
     await api('vote',{mid:m.id,choices})
     if(older.includes(m)){
      const batch=await api('history?chat='+encodeURIComponent(m.cid)+'&before='+(m.id+1))
      const fresh=batch.find(x=>x.id===m.id)
      if(fresh&&older.includes(m)){Object.assign(m,fresh);renderChat(true)}
     }
     if(g===generation)await sync()
    }finally{card.querySelectorAll('button').forEach(t=>t.disabled=false)}
   },'poll-choice')
   button.setAttribute('aria-pressed',String(on))
   button.append(el('span','',(on?'✓ ':'')+label),el('b','',String(count)))
   button.style.setProperty('--share',100*count/Math.max(1,p.votes.length)+'%')
   card.append(button)
  })
  card.append(btn('View votes ('+p.votes.length+')',()=>{
   const d=openDialog('Votes')
   d.append(el('strong','',p.question))
   p.options.forEach((label,i)=>{
    const names=p.votes.filter(v=>v.choices.includes(i)).map(v=>v.name)
    d.append(el('h3','',label+' · '+names.length),el('p','',names.join(', ')||'No votes yet'))
   })
  },'poll-results'))
  b.append(card)
 }
 return {reset,update,manage,menu,quickCalls,tools,poll,selected,matches:c=>!selected()||selected().rooms.includes(c.id)}
})()

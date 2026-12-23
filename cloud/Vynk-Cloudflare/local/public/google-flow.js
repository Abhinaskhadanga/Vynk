'use strict'
const statusLine=document.getElementById('status'),box=document.getElementById('choose')
const params=new URLSearchParams(location.search),purpose=params.get('action')==='link'?'link':'login'
async function send(path,data){
 const r=await fetch('/api/google/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'Please try again.')
 return result
}
function problem(e){box.replaceChildren();statusLine.textContent=e.message||'Unable to sign in. Try again.'}
async function begin(){
 const {client,nonce}=await send('start',{purpose})
 const sdk=document.createElement('script')
 sdk.src='https://accounts.google.com/gsi/client'
 sdk.onerror=()=>problem(Error('Could not reach Google. Check your connection.'))
 sdk.onload=()=>{
  statusLine.textContent=purpose==='link'?'Choose your own Google account to link to Vynk.':'Choose the Google account you previously linked in Settings.'
  google.accounts.id.initialize({client_id:client,nonce,auto_select:false,callback:result=>finish(result.credential,nonce).catch(problem)})
  google.accounts.id.renderButton(box,{theme:'outline',size:'large',text:'continue_with'})
 }
 document.head.append(sdk)
}
async function finish(credential,nonce){
 box.replaceChildren();statusLine.textContent='Checking your Google account…'
 const proof=await send('verify',{credential,nonce})
 if(params.get('app')==='1'){
  statusLine.textContent=proof.email+' · Copy the '+purpose+' code and paste it into your own Vynk app within two minutes. Never share this code.'
  const field=document.createElement('input'),copy=document.createElement('button')
  field.readOnly=true;field.value=proof.code;copy.textContent='Copy code'
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent='Copied · Return to app'}catch{field.select()}}
  box.append(field,copy)
  setTimeout(()=>problem(Error('Code expired. Start again from the app.')),120000)
 }else{
  if(purpose==='login')await send('login',{code:proof.code})
  else sessionStorage.setItem('cc-google-link',proof.code)
  location.replace('/')
 }
}
begin().catch(problem)

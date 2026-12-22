'use strict'
const Recovery=(()=>{
 const android=navigator.userAgent.includes('ConnectChatAndroid/')
 const send=(op,data={})=>api('recovery/'+op,data)
 const read=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 const write=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
 const pinKey='cc-recovery-device'
 function pane(title,description){
  const d=openDialog(title),box=el('div','recovery')
  d.append(box)
  if(description)box.append(el('p','',description))
  return box
 }
 function field(box,label,type='password'){
  const l=el('label','',label),i=el('input')
  i.type=type;i.placeholder=label;i.autocomplete='off';i.spellcheck=false
  l.append(i);box.append(l);return i
 }
 function button(box,label,fn,primary=false){
  const b=btn(label,async()=>{
   if(b.disabled)return
   b.disabled=true;box.querySelector('.rec-error')?.remove()
   try{await fn()}catch(e){
    const msg=el('p','rec-error',e.name==='NotAllowedError'?'Cancelled or unavailable on this device. Try another option.':e.message)
    msg.role='alert';box.append(msg);msg.scrollIntoView({block:'nearest'})
   }finally{b.disabled=false}
  },primary?'primary':'option')
  box.append(b)
 }
 function complete(proof){
  const box=pane('Account found','Your username is @'+proof.handle+'. Your existing chats stay with this account.')
  button(box,'Sign in without changing password',async()=>{
   await send('finish',{ticket:proof.ticket});location.replace('/')
  },true)
  box.append(el('p','','Or choose a new password to sign out all other sessions.'))
  const pass=field(box,'New password'),again=field(box,'Repeat new password')
  pass.autocomplete=again.autocomplete='new-password'
  button(box,'Reset password and sign in',async()=>{
   if(pass.value!==again.value)throw Error('Passwords must match.')
   await send('finish',{ticket:proof.ticket,reset:true,password:pass.value})
   location.replace('/')
  })
 }
 async function device(kind,password,test=false,login=false,box=null,checkOnly=false){
  const current=()=>!box||(box.isConnected&&$('dialog').open&&!user)
  if(!current())return
  if(password===undefined&&kind!=='passkey'&&!localStorage.getItem(kind==='android'?'cc-biometric':'cc-platform')){
   throw Error('Sign in with your password or passkey first. Then open Settings → Account recovery → Set up fingerprint or face unlock on this device.')
  }
  const enroll=password!==undefined
  if(kind!=='android'&&(!window.PublicKeyCredential||!navigator.credentials||(android&&!navigator.userAgent.includes('ConnectChatPasskeys/1')))){
   throw Error(android?'Passkeys are unavailable on this phone. Update Android System WebView and enable a passkey provider, or choose another method.':'Passkeys are unavailable here. Use an updated secure browser.')
  }
  const {challenge,rp}=await send('challenge',{kind,enroll,password,test})
  if(!current())return
  const data={kind,challenge,test}
  if(kind==='android'){
   const keyId=enroll?write(crypto.getRandomValues(new Uint8Array(24))):localStorage.getItem('cc-biometric')
   if(!keyId)throw Error('Enable biometrics in Settings on this device first.')
   const value=prompt('ConnectChat.biometric',JSON.stringify({challenge,keyId,enroll,test,login}))
   if(!value)throw Error('Biometric check cancelled or unsupported. Use another method.')
   Object.assign(data,JSON.parse(value),{keyId})
  }else{
   const platform=kind==='platform'
   const opts={challenge:read(challenge),timeout:90000,userVerification:'required'}
   let cred
   if(enroll){
    cred=await navigator.credentials.create({publicKey:{...opts,rp:{name:'Vynk',id:rp},
     user:{id:new TextEncoder().encode(user.id+':'+kind),name:user.handle,displayName:user.name},
     pubKeyCredParams:[{type:'public-key',alg:-7}],attestation:'none',
     authenticatorSelection:{residentKey:platform?'preferred':'required',requireResidentKey:!platform,userVerification:'required',...(platform?{authenticatorAttachment:'platform'}:{})}}})
    if(!cred.response.getPublicKey?.())throw Error('Update your browser or Android System WebView for passkeys.')
    data.publicKey=write(cred.response.getPublicKey());data.auth=write(cred.response.getAuthenticatorData())
   }else{
    if(platform){
     const keyId=localStorage.getItem('cc-platform')
     if(!keyId)throw Error('Set up device unlock on this browser first.')
     opts.allowCredentials=[{type:'public-key',id:read(keyId),transports:['internal']}]
    }
    cred=await navigator.credentials.get({publicKey:{...opts,rpId:rp}})
    data.auth=write(cred.response.authenticatorData);data.signature=write(cred.response.signature)
   }
   data.keyId=write(cred.rawId);data.client=write(cred.response.clientDataJSON)
  }
  if(!current())return
  const result=await send(enroll?'register':'assert',data)
  if(test){
   if(!result.checked)throw Error('Could not confirm this device.')
   if(checkOnly)return true
   const x=pane('Verification passed',(kind==='passkey'?'Passkey':'Device unlock')+' verified for @'+user.handle+'. You are still signed in.')
   button(x,'Done',closeDialog,true)
   return
  }
  if(login){
   if(!current())return
   await send('finish',{ticket:result.ticket})
   location.replace('/')
   return
  }
  if(!enroll)return complete(result)
  if(kind!=='passkey')localStorage.setItem(kind==='android'?'cc-biometric':'cc-platform',data.keyId)
  done('Device registered')
 }
 function done(msg){closeDialog();toast(msg)}
 async function pair(){
  const box=pane('Use another device','On your signed-in device, open Settings → Account recovery → Approve another device. Scan this QR or enter the number. Expires in two minutes.')
  const {ticket,code}=await send('pair')
  if(!box.isConnected)return
  if(!window.ChatQR)await new Promise(resolve=>{
   const script=el('script');script.onload=script.onerror=resolve;script.src='/qr.js';document.head.append(script)
  })
  if(!box.isConnected)return
  if(!window.ChatQR){box.append(el('strong','pair-code',code));return}
  const qr=new window.ChatQR(6,0)
  qr.addData(location.origin+'/#pair='+code);qr.make()
  const canvas=el('canvas'),ctx=canvas.getContext('2d'),n=qr.getModuleCount()
  canvas.width=canvas.height=(n+8)*6
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='black'
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*6,(y+4)*6,6,6)
  box.append(canvas,el('strong','pair-code',code.match(/.{3}/g).join(' ')))
  const status=el('p','','Waiting for approval…');box.append(status)
  const end=Date.now()+120000
  while(Date.now()<end){
   await new Promise(r=>setTimeout(r,2400))
   if(!box.isConnected||!$('dialog').open)return
   try{
    const proof=await send('poll',{ticket})
    if(!proof.pending){if(box.isConnected&&$('dialog').open)complete(proof);return}
   }catch{break}
  }
  status.textContent='Expired or disconnected. Start again.'
 }
 function approve(code=''){
  const box=pane('Approve another device','Only approve a device in your hands. Approval lets it read your chats and reset your password. Never use a code someone sent you.')
  const input=field(box,'12-digit number','text');input.inputMode='numeric';input.value=code
  if(window.BarcodeDetector)button(box,'Scan QR with camera',async()=>{
   const detector=new BarcodeDetector({formats:['qr_code']})
   const v=el('video'),stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
   try{
    v.muted=true;v.playsInline=true;v.srcObject=stream;box.append(v);await v.play()
    const end=Date.now()+30000
    while(box.isConnected&&$('dialog').open&&Date.now()<end){
     const [hit]=await detector.detect(v)
     if(hit?.rawValue.startsWith(location.origin+'/#pair=')&&/^\d{12}$/.test(hit.rawValue.split('=')[1])){input.value=hit.rawValue.split('=')[1];break}
     await new Promise(r=>setTimeout(r,200))
    }
   }finally{stream.getTracks().forEach(t=>t.stop());v.remove()}
  })
  button(box,'Review device approval',()=>{
   const code=input.value.replace(/\s/g,'')
   if(!/^\d{12}$/.test(code))throw Error('Enter all 12 digits.')
   const confirm=pane('Allow full account access?','Check that '+code+' appears on your own other device. It will be able to open @'+user.handle+' and change your password.')
   button(confirm,'Approve my own device',async()=>{await send('approve',{code});done('Approved')},true)
   button(confirm,'Cancel',closeDialog)
  },true)
 }
 function forgot(){
  const box=pane('Recover your account','Choose a method you set up earlier or approve from a device where you are still signed in.')
  button(box,'Enter emergency code',()=>{
   const x=pane('Emergency code','Each code works once. It is used when you verify it.')
   const code=field(x,'One-time recovery code')
   button(x,'Verify code',async()=>complete(await send('code',{code:code.value})),true)
  })
  button(box,'Use device PIN',()=>{
   const x=pane('Recovery PIN','Use your enrolled device. Five incorrect attempts lock PIN recovery until you set it up again.')
   const pin=field(x,'Six-digit PIN');pin.inputMode='numeric';pin.maxLength=6
   button(x,'Verify PIN',async()=>complete(await send('pin',{pin:pin.value,device:localStorage.getItem(pinKey)})),true)
  })
  button(box,'Fingerprint or face unlock',()=>device(android?'android':'platform'))
  button(box,'Use a passkey',()=>device('passkey'))
  button(box,'Show QR for another device',pair)
 }
 function protect(title,help,fn,pin=false){
  const box=pane(title,help),pass=field(box,'Current password')
  let a,b
  if(pin){a=field(box,'New six-digit PIN');b=field(box,'Repeat PIN');a.inputMode=b.inputMode='numeric';a.maxLength=b.maxLength=6}
  button(box,'Continue',async()=>{
   if(pin&&a.value!==b.value)throw Error('PINs must match.')
   await fn(pass.value,a?.value)
  },true)
 }
 async function settings(){
  const {methods,sessions}=await send('status')
  const box=pane('Account recovery','Prepare a backup method before you lose access. Keep your codes private.')
  button(box,'Approve another device',()=>approve(),true)
  button(box,'Set device PIN',()=>protect('Recovery PIN','Replaces the previous PIN and binds recovery to this installation. Clearing app data removes access.',async(password,pin)=>{
   const {device}=await send('pin-set',{password,pin});localStorage.setItem(pinKey,device);done('Recovery PIN saved')
  },true))
  button(box,'Generate 10 emergency codes',()=>protect('New emergency codes','This replaces all earlier emergency codes.',async password=>{
   const {codes}=await send('codes',{password})
   const x=pane('Save your codes now','Keep these in a private password manager. You cannot view them again.')
   x.append(el('pre','',codes.join('\n')))
   button(x,'Copy codes',async()=>{await navigator.clipboard.writeText(codes.join('\n'));toast('Copied')})
   button(x,'I saved my codes',closeDialog,true)
  }))
  button(box,'Set up fingerprint or face unlock',()=>protect('Device unlock','Uses your device security. Browsers may allow the screen lock PIN.',p=>device(android?'android':'platform',p)))
  button(box,'Set up a passkey',()=>protect('Passkey','Use your passkey provider to sign in later.',p=>device('passkey',p)))
  const unlock=android?'android':'platform'
  if(methods.some(m=>m.kind===unlock))button(box,'Test device unlock',()=>device(unlock,undefined,true))
  if(methods.some(m=>m.kind==='passkey'))button(box,'Test passkey',()=>device('passkey',undefined,true))
  const labels={code:'emergency codes',pin:'PIN',android:'Android biometrics',platform:'browser unlock',passkey:'passkeys'}
  if(methods.length)box.append(el('strong','','Active recovery methods'))
  for(const m of methods)button(box,'Remove '+labels[m.kind]+' ('+m.total+')',()=>protect('Remove method','Remove all '+labels[m.kind]+' from this account?',async password=>{if(m.kind==='platform'&&AppLock.enabled())throw Error('Turn off App Lock in this browser first.');await send('remove',{password,kind:m.kind});done('Removed')}))
  box.append(el('strong','','Signed-in sessions · '+sessions.length))
  for(const s of sessions)box.append(el('small','',(s.current?'This device':'Other session')+' · expires '+new Date(s.expires).toLocaleString()))
  if(sessions.length>1)button(box,'Sign out other sessions',()=>protect('Sign out others','Keep this session only.',async password=>{await send('others',{password});done('Other sessions signed out')}))
 }
 function direct(bio=false){
  const kind=bio?(android?'android':'platform'):'passkey'
  const box=bio?pane('Fingerprint or face unlock',android?'Confirm with your enrolled fingerprint or supported face unlock.':'Confirm with device unlock. Your browser may also offer your screen lock.'):pane('Sign in with a passkey','Choose your saved Vynk passkey and confirm on this device.')
  button(box,bio?'Try device unlock':'Choose passkey',()=>device(kind,undefined,false,true,box),true)
  button(box,'Use password',()=>{closeDialog();setAuth('login');$('authHandle').focus()})
  button(box,'Use another method',forgot)
  box.querySelector('button').click()
 }
 const link=btn('Forgot username or password?',forgot,'recovery-link');$('authForm').after(link)
 const quick=el('div','quick-login');quick.id='quickLogin';quick.hidden=mode!=='login'
 quick.append(btn('Fingerprint or face unlock',()=>direct(true),'quick-option'),btn('Sign in with a passkey',()=>direct(false),'quick-option'))
 link.before(quick)
 if(android&&['#sign-in-passkey','#sign-in-biometric'].includes(location.hash)){
  const bio=location.hash==='#sign-in-biometric'
  history.replaceState(null,'','/');setAuth('login');direct(bio)
 }
 if(location.hash==='#recover'){history.replaceState(null,'','/');setAuth('login');forgot()}
 if(/^#pair=\d{12}$/.test(location.hash)){
  const code=location.hash.slice(6);history.replaceState(null,'','/')
  let ticks=0
  const timer=setInterval(()=>{if(user||ticks++>120){clearInterval(timer);if(user)approve(code)}},250)
 }
 return {forgot,settings,approve,checkLock:()=>device('platform',undefined,true,false,null,true),enrollLock:p=>device('platform',p)}
})()

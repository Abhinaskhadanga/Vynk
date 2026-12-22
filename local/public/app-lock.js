// Android protects the entire Activity independently, even before the page loads.
const AppLock=(()=>{
 const native=navigator.userAgent.includes('ConnectChatLock/1')
 const key='cc-app-lock-v1', enabled=()=>!native&&localStorage.getItem(key)==='on'
 let locked=enabled(),epoch=0,busy=false
 const shield=document.createElement('main')
 shield.id='appShield'
 shield.innerHTML='<section><h1>Vynk is locked</h1><p role="status">Verify your identity to continue.</p><button class="primary">Unlock Vynk</button><button class="option">Sign out instead</button></section>'
 const [retry,exit]=shield.querySelectorAll('button'),message=shield.querySelector('p')
 function render(){
  shield.hidden=!locked
  document.documentElement.classList.toggle('cc-locked',locked)
 }
 function conceal(){
  if(!enabled())return
  locked=true
  epoch++
  render()
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  message.textContent='Verify your identity to continue.'
 }
 async function unlock(){
  if(!locked||busy||document.hidden)return
  const id=epoch
  busy=retry.disabled=true
  try{
   await Recovery.checkLock()
   if(id!==epoch||document.hidden)return
   locked=false
   render()
   sync()
  }catch(e){
   if(id===epoch)message.textContent='Still locked. Try again or sign out to use your password.'
  }finally{
   busy=retry.disabled=false
   if(locked&&!document.hidden&&id!==epoch&&!exit.disabled)unlock()
  }
 }
 function signedOut(){if(!native)localStorage.removeItem(key)}
 retry.onclick=unlock
 exit.onclick=async()=>{
  exit.disabled=true
  epoch++
  try{await api('logout',{});signedOut();location.replace('/')}
  catch{message.textContent='Could not sign out. Check your connection and try again.';exit.disabled=false}
 }
 if(!native){
  document.body.append(shield)
  render()
  document.addEventListener('visibilitychange',()=>document.hidden?conceal():unlock())
  window.addEventListener('pagehide',conceal)
  window.addEventListener('pageshow',unlock)
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null)location.reload()})
 }
 function settings(){
  const cmd=op=>prompt('ConnectChat.appLock',op)
  const state=native?cmd('status'):enabled()?'on':'off'
  const box=el('div','recovery')
  openDialog('App Lock').append(box)
  if(!state||state==='unsupported'){
   box.append(el('p','','App Lock needs Android 9 or newer and a strong biometric.'))
   return
  }
  const on=state==='on'
  box.append(el('strong','',on?'App Lock is on':'App Lock is off'),
   el('p','',native?'Use a fingerprint or supported face unlock every time you open or return to Vynk. Screenshots are blocked while enabled.':'Protect this browser when you open or return to the tab. Your device may allow a screen PIN. Signing out clears this browser lock.'),
   el('p','','Notification previews are unchanged.'))
  const enroll=!native&&!on&&!localStorage.getItem('cc-platform')
  const password=el('input')
  if(enroll){
   password.type='password'
   password.placeholder='Current password'
   password.autocomplete='current-password'
   box.append(el('p','','Confirm your password to register device unlock for sign-in and App Lock.'),password)
  }
  const error=el('p','rec-error')
  if(on)box.append(btn('Lock now',()=>{
   closeDialog()
   if(native)cmd('now')
   else{conceal();unlock()}
  },'primary'))
  const toggle=btn(on?'Turn off App Lock':'Turn on App Lock',async()=>{
   toggle.disabled=true
   const start=epoch
   try{
    if(native){
     const result=cmd(on?'disable':'enable')
     if(result!=='ok')throw Error(result||'Verification cancelled.')
    }else{
     if(enroll){
      if(!password.value)throw Error('Enter your current password.')
      await Recovery.enrollLock(password.value)
     }else await Recovery.checkLock()
     if(start!==epoch||document.hidden||locked)return
     if(on)signedOut()
     else localStorage.setItem(key,'on')
    }
    settings()
   }catch(e){error.textContent=e.name==='NotAllowedError'?'Verification cancelled. Try again.':e.message}
   finally{toggle.disabled=false}
  },on?'option':'primary')
  box.append(toggle,error)
 }
 return {settings,enabled,locked:()=>locked,signedOut}
})()
